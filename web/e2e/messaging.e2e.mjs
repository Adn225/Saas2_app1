// Messagerie parent ↔ enseignant de bout en bout, contre le backend réel :
// le parent ouvre un fil depuis un profil et écrit → un numéro de téléphone est refusé →
// l'enseignant voit la pastille, ouvre le fil et répond → le parent reçoit la réponse sans recharger →
// le parent signale la conversation → l'administrateur traite le signalement.
//
// Lancer : npm run e2e:messaging   (frontend :3000, backend :8000 en mode DEBUG)
// Les sessions sont ouvertes par jetons émis via le shell Django : le parcours OTP est déjà couvert
// par core-journey.e2e.mjs et le quota OTP est de 10 requêtes par heure.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE_URL, djangoShell, launchBrowser, loginWithMintedTokens, step } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const artifacts = path.join(here, "test-results");
const stamp = String(Date.now());
const tag = stamp.slice(-6);
const PARENT_EMAIL = `e2e+msg${stamp}@demo.edulink.test`;
const PARENT_NAME = `Parent Msg${tag}`;
const TEACHER_EMAIL = "enseignant2@demo.edulink.test";
const ADMIN_EMAIL = "admin@demo.edulink.test";
const FIRST_MESSAGE = `Bonjour, ma fille est en CM2 (${tag}). Êtes-vous disponible le samedi ?`;
const REPLY = `Bonjour, oui, le samedi matin me convient (${tag}).`;
const REPORT_DETAILS = `Signalement de test e2e ${tag}`;
const TIMEOUT = 15_000;

async function expectVisible(locator, message) {
  await locator.first().waitFor({ state: "visible", timeout: TIMEOUT }).catch((error) => {
    throw new Error(`${message}\n${error.message}`);
  });
}

async function main() {
  mkdirSync(artifacts, { recursive: true });
  const teacherId = djangoShell(
    `from apps.teachers.models import TeacherProfile; print(TeacherProfile.objects.get(user__email='${TEACHER_EMAIL}').pk)`,
  );
  const browser = await launchBrowser();
  const contexts = {
    parent: await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "fr-FR" }),
    teacher: await browser.newContext({ viewport: { width: 360, height: 760 }, locale: "fr-FR" }),
    admin: await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "fr-FR" }),
  };
  const parent = await contexts.parent.newPage();
  const teacher = await contexts.teacher.newPage();
  const admin = await contexts.admin.newPage();
  const pageErrors = [];
  for (const [name, page] of [["parent", parent], ["enseignant", teacher], ["admin", admin]]) {
    page.setDefaultTimeout(TIMEOUT);
    page.on("pageerror", (error) => pageErrors.push(`[${name}] ${error.message}`));
  }

  try {
    console.log(`Messagerie e2e — parent ${PARENT_EMAIL}`);

    // 0. Nouveau parent (jetons injectés), choix du rôle par l'interface.
    await loginWithMintedTokens(parent, PARENT_EMAIL);
    await parent.waitForURL("**/bienvenue**");
    await parent.getByText("Je suis parent").click();
    await parent.getByLabel("Nom complet").fill(PARENT_NAME);
    await parent.getByRole("button", { name: "Continuer" }).click();
    await parent.waitForURL("**/parent");

    // 1. Le parent ouvre un fil depuis le profil public et envoie un message (Entrée).
    await parent.goto(`${BASE_URL}/enseignants/${teacherId}`);
    await parent.getByRole("button", { name: "Contacter l'enseignant" }).click();
    await parent.waitForURL(/\/parent\/messages\?c=[0-9a-f-]{36}$/);
    await expectVisible(parent.getByTestId("contacts-hint"), "Information sur le partage de coordonnées attendue");
    const composer = parent.getByLabel("Votre message");
    await composer.fill(FIRST_MESSAGE);
    await composer.press("Enter");
    await expectVisible(parent.locator('[data-testid="message"][data-mine="true"]', { hasText: FIRST_MESSAGE }), "Message envoyé attendu dans le fil");
    assert.equal(await composer.inputValue(), "", "le champ doit être vidé après l'envoi");
    step("fil ouvert depuis le profil, premier message envoyé");

    // 2. Un message contenant un numéro de téléphone est refusé, avec l'explication sous le champ.
    const withPhone = "Appelez-moi directement au 07 08 09 10 11.";
    await composer.fill(withPhone);
    await composer.press("Enter");
    await expectVisible(parent.getByTestId("composer-error").getByText(/n'est possible\s+qu'après la confirmation/), "Refus des coordonnées attendu sous le champ");
    assert.equal(await parent.getByTestId("message").count(), 1, "le message refusé ne doit pas apparaître dans le fil");
    assert.equal(await composer.inputValue(), withPhone, "le texte refusé doit rester dans le champ");
    await composer.fill("");
    step("numéro de téléphone refusé avec l'explication du serveur");

    // 3. L'enseignant (360 px) voit la pastille, ouvre le fil et répond.
    await loginWithMintedTokens(teacher, TEACHER_EMAIL, "/enseignant");
    await teacher.waitForURL("**/enseignant");
    const tabBar = teacher.getByRole("navigation", { name: "Espace enseignant" }).last();
    await expectVisible(tabBar.getByRole("link", { name: /Messages/ }).getByTestId("nav-badge"), "Pastille de messages non lus attendue");
    await tabBar.getByRole("link", { name: /Messages/ }).click();
    await teacher.waitForURL("**/enseignant/messages");
    const item = teacher.getByTestId("conversation-item").filter({ hasText: PARENT_NAME });
    await expectVisible(item.getByTestId("conversation-unread"), "Compteur de non-lus sur la conversation attendu");
    await item.click();
    await teacher.waitForURL(/\/enseignant\/messages\?c=/);
    await expectVisible(teacher.locator('[data-testid="message"][data-mine="false"]', { hasText: FIRST_MESSAGE }), "Message du parent attendu côté enseignant");
    await teacher.getByLabel("Votre message").fill(REPLY);
    await teacher.getByRole("button", { name: "Envoyer le message" }).click();
    await expectVisible(teacher.locator('[data-testid="message"][data-mine="true"]', { hasText: REPLY }), "Réponse attendue dans le fil enseignant");
    await teacher.screenshot({ path: path.join(artifacts, "messaging-teacher-360.png") });
    await teacher.getByRole("link", { name: "Retour à la liste des conversations" }).click();
    await teacher.waitForURL((url) => url.pathname === "/enseignant/messages" && !url.search);
    await item.waitFor({ state: "visible" });
    await item.getByTestId("conversation-unread").waitFor({ state: "detached" });
    step("enseignant : pastille visible, fil ouvert et marqué lu, réponse envoyée");

    // 4. Le parent reçoit la réponse par interrogation périodique, sans recharger la page.
    const navigations = [];
    parent.on("framenavigated", (frame) => frame === parent.mainFrame() && navigations.push(frame.url()));
    await expectVisible(parent.locator('[data-testid="message"][data-mine="false"]', { hasText: REPLY }), "Réponse reçue par le parent (polling) attendue");
    assert.deepEqual(navigations, [], "la réponse doit arriver sans navigation ni rechargement");
    await parent.screenshot({ path: path.join(artifacts, "messaging-parent-1280.png") });
    step("parent : réponse reçue sans rechargement");

    // 5. Le parent signale la conversation (confidentiel).
    await parent.getByRole("button", { name: "Signaler" }).click();
    const dialog = parent.getByRole("dialog");
    await expectVisible(dialog.getByText("Votre signalement est confidentiel"), "Mention de confidentialité attendue");
    await dialog.getByRole("button", { name: "Envoyer le signalement" }).click();
    await expectVisible(dialog.getByText("Choisissez le motif du signalement."), "Validation du motif attendue");
    await dialog.getByLabel("Motif").selectOption("off_platform");
    await dialog.getByLabel("Précisions (facultatif)").fill(REPORT_DETAILS);
    await dialog.getByRole("button", { name: "Envoyer le signalement" }).click();
    await dialog.waitFor({ state: "hidden" });
    await expectVisible(parent.getByText(/Signalement transmis à notre équipe/), "Confirmation du signalement attendue");
    step("conversation signalée par le parent");

    // 6. L'administrateur voit le signalement et le traite.
    await loginWithMintedTokens(admin, ADMIN_EMAIL, "/admin/signalements");
    await admin.waitForURL("**/admin/signalements");
    const report = admin.getByTestId("safety-report").filter({ hasText: REPORT_DETAILS });
    await expectVisible(report.getByText("Incitation à payer hors plateforme"), "Signalement attendu dans la file");
    await expectVisible(report.getByText(FIRST_MESSAGE), "Extrait de la conversation attendu");
    await expectVisible(report.getByText(PARENT_NAME), "Nom du parent attendu");
    await report.getByRole("button", { name: "Enregistrer la décision" }).click();
    await expectVisible(report.getByText(/Indiquez la suite donnée/), "Note obligatoire attendue");
    await report.getByLabel("Décision").selectOption("resolved");
    await report.getByLabel("Note de traitement").fill("Rappel des règles envoyé aux deux parties (test e2e).");
    await report.getByRole("button", { name: "Enregistrer la décision" }).click();
    await report.waitFor({ state: "detached" });
    await admin.getByLabel("File").selectOption("resolved");
    await expectVisible(report.getByText("Rappel des règles envoyé aux deux parties (test e2e)."), "Signalement traité attendu dans la file « Traités »");
    step("signalement traité par l'administrateur");

    assert.deepEqual(pageErrors, [], "erreurs JavaScript dans la page");
    console.log("\nRÉSULTAT : SUCCÈS — messagerie validée.");
  } catch (error) {
    for (const [name, page] of [["parent", parent], ["teacher", teacher], ["admin", admin]]) {
      await page.screenshot({ path: path.join(artifacts, `failure-messaging-${name}.png`), fullPage: true }).catch(() => {});
    }
    console.error(`\nRÉSULTAT : ÉCHEC — ${error.message}`);
    console.error(`  parent : ${parent.url()}\n  enseignant : ${teacher.url()}\n  admin : ${admin.url()}`);
    if (pageErrors.length) console.error(`  erreurs page : ${pageErrors.join(" | ")}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
