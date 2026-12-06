// Parcours principal de bout en bout, contre le backend réel (http://localhost:8000) :
// parent : inscription → recherche → réservation ; enseignant : acceptation ; parent : paiement sandbox ;
// enseignant : démarrage, fin avec le code du parent, rapport ; parent : avis.
//
// Lancer : npm run e2e   (frontend sur :3000, backend sur :8000 en mode DEBUG)
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE_URL, futureSlot, launchBrowser, loginWithOtp, shiftBookingSessionsToNow, step } from "./helpers.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const artifacts = path.join(here, "test-results");
const stamp = Date.now();
const PARENT_EMAIL = `e2e+${stamp}@demo.edulink.test`;
const TEACHER_EMAIL = "enseignant1@demo.edulink.test";
const TEACHER_NAME = "Kouadio Yao";
const CHILD = `Élève${String(stamp).slice(-6)}`;
const TIMEOUT = 15_000;

async function expectVisible(locator, message) {
  await locator.first().waitFor({ state: "visible", timeout: TIMEOUT }).catch((error) => {
    throw new Error(`${message}\n${error.message}`);
  });
}

async function main() {
  mkdirSync(artifacts, { recursive: true });
  const browser = await launchBrowser();
  const parentContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  const teacherContext = await browser.newContext({ viewport: { width: 360, height: 760 }, locale: "fr-FR" }); // mobile d'entrée de gamme
  const parent = await parentContext.newPage();
  const teacher = await teacherContext.newPage();
  parent.setDefaultTimeout(TIMEOUT);
  teacher.setDefaultTimeout(TIMEOUT);
  const pageErrors = [];
  for (const [name, page] of [["parent", parent], ["enseignant", teacher]]) {
    page.on("pageerror", (error) => pageErrors.push(`[${name}] ${error.message}`));
  }

  try {
    console.log(`Parcours e2e — parent ${PARENT_EMAIL}`);

    // 1. Inscription du parent (OTP + conditions), choix du rôle.
    await loginWithOtp(parent, PARENT_EMAIL, { acceptTerms: true });
    await parent.waitForURL("**/bienvenue**");
    await parent.getByText("Je suis parent").click();
    await parent.getByLabel("Nom complet").fill("Parent E2E");
    await parent.getByRole("button", { name: "Continuer" }).click();
    await parent.waitForURL("**/parent");
    await expectVisible(parent.getByRole("heading", { name: "Bonjour Parent" }), "Tableau de bord parent attendu");
    step("parent inscrit et connecté");

    // 2. Recherche d'un enseignant avec filtres (conservés dans l'URL).
    await parent.goto(`${BASE_URL}/enseignants`);
    const filters = parent.getByRole("complementary", { name: "Filtres de recherche" });
    await filters.getByLabel("Matière").selectOption({ label: "Mathématiques" });
    await parent.waitForURL(/subject=\d+/);
    await filters.getByLabel("Nom ou mot-clé").fill("Kouadio");
    await filters.getByRole("button", { name: "Appliquer" }).click();
    await parent.waitForURL(/q=Kouadio/);
    await parent.getByRole("link", { name: new RegExp(`^${TEACHER_NAME}`) }).click();
    await parent.waitForURL(/\/enseignants\/[0-9a-f-]{36}$/);
    await expectVisible(parent.getByRole("heading", { level: 1, name: new RegExp(TEACHER_NAME) }), "Profil public attendu");
    step("enseignant trouvé par la recherche");

    // 3. Réservation d'un cours ponctuel (ajout de l'enfant au passage).
    await parent.locator("a:visible", { hasText: "Réserver un cours" }).click();
    await parent.waitForURL("**/parent/reserver/**");
    await parent.getByRole("button", { name: "Ajouter un enfant" }).click();
    const childDialog = parent.getByRole("dialog");
    await childDialog.getByLabel("Prénom").fill(CHILD);
    await childDialog.getByRole("checkbox", { name: /parent ou le tuteur légal/ }).check();
    await childDialog.getByRole("button", { name: "Ajouter l'enfant" }).click();
    await childDialog.waitFor({ state: "hidden" });
    await parent.getByLabel("Matière").selectOption({ label: "Mathématiques" });
    await parent.getByText("Cours ponctuel", { exact: true }).click();
    await parent.getByLabel("Date et heure").fill(futureSlot(3 + Math.floor(Math.random() * 300), 8 + Math.floor(Math.random() * 10)));
    await parent.getByLabel("Durée").selectOption("90");
    await parent.getByLabel("Message (facultatif)").fill("Réservation créée par le test e2e.");
    const preview = (await parent.getByTestId("price-preview").innerText()).replace(/\s/g, " ");
    assert.match(preview, /^\d[\d ]* FCFA$/, `aperçu du prix inattendu : ${preview}`);
    await parent.getByRole("button", { name: "Envoyer la demande" }).click();
    await parent.waitForURL(/\/parent\/reservations\/[0-9a-f-]{36}$/);
    const bookingId = parent.url().split("/").pop();
    await expectVisible(parent.locator('[data-testid="booking-status"][data-status="pending"]'), "Statut « en attente » attendu");
    step(`réservation créée (${bookingId}, ${preview})`);

    // 4. L'enseignant accepte la demande (sur mobile 360 px).
    await loginWithOtp(teacher, TEACHER_EMAIL, { next: "/enseignant/demandes" });
    await teacher.waitForURL("**/enseignant/demandes");
    const request = teacher.getByTestId("request-card").filter({ hasText: CHILD });
    await request.getByRole("button", { name: "Accepter la demande" }).click();
    await request.waitFor({ state: "detached" });
    step("demande acceptée par l'enseignant");

    // 5. Le parent règle via le sandbox.
    await parent.reload();
    await expectVisible(parent.locator('[data-testid="booking-status"][data-status="accepted"]'), "Statut « à régler » attendu");
    await parent.getByText("Orange Money", { exact: true }).click();
    await parent.getByRole("button", { name: /^Payer / }).click();
    const sandbox = parent.getByTestId("sandbox-panel");
    await expectVisible(sandbox.getByText("Paiement de démonstration (sandbox)"), "Panneau sandbox attendu");
    await sandbox.getByRole("button", { name: "Simuler un paiement réussi" }).click();
    await expectVisible(parent.locator('[data-testid="booking-status"][data-status="confirmed"]'), "Statut « confirmée » attendu");
    const code = (await parent.getByTestId("confirmation-code").innerText()).trim();
    assert.match(code, /^\d{6}$/, "code de confirmation à 6 chiffres attendu");
    await parent.goto(`${BASE_URL}/parent/paiements`);
    await expectVisible(parent.getByText(/Reçu n°/), "Reçu attendu dans la liste des paiements");
    step("paiement sandbox réussi, code de confirmation visible, reçu émis");

    // 6. Séance ramenée au présent (côté base), puis démarrée par l'enseignant.
    assert.equal(shiftBookingSessionsToNow(bookingId), "1");
    await teacher.goto(`${BASE_URL}/enseignant/seances`);
    const session = teacher.getByTestId("teacher-session").filter({ hasText: CHILD });
    await session.getByRole("button", { name: "Démarrer la séance" }).click();
    await expectVisible(session.getByRole("button", { name: "Terminer avec le code du parent" }), "Séance en cours attendue");
    step("séance démarrée");

    // 7. Fin de séance : un mauvais code est refusé, le bon code termine la séance.
    await session.getByRole("button", { name: "Terminer avec le code du parent" }).click();
    const endDialog = teacher.getByRole("dialog");
    const wrong = code === "000000" ? "111111" : "000000";
    await endDialog.getByLabel("Code de confirmation du parent").fill(wrong);
    await endDialog.getByRole("button", { name: "Valider la fin de séance" }).click();
    await expectVisible(endDialog.getByText("Code de confirmation incorrect."), "Erreur de code attendue");
    await endDialog.getByLabel("Code de confirmation du parent").fill(code);
    await endDialog.getByRole("button", { name: "Valider la fin de séance" }).click();
    step("séance terminée avec le code du parent (mauvais code refusé)");

    // 8. Rapport pédagogique.
    const reportDialog = teacher.getByRole("dialog");
    await expectVisible(reportDialog.getByRole("heading", { name: "Rapport de séance" }), "Formulaire de rapport attendu");
    await reportDialog.getByLabel("Chapitres abordés").fill("Équations du second degré");
    await reportDialog.getByLabel("Bilan de la séance").fill("Notions comprises, méthode à consolider.");
    await reportDialog.getByLabel("Travail à faire (facultatif)").fill("Exercices 4 à 7 page 52.");
    await reportDialog.getByText("4", { exact: true }).click();
    await reportDialog.getByRole("button", { name: "Envoyer le rapport" }).click();
    await reportDialog.waitFor({ state: "hidden" });
    await expectVisible(session.getByTestId("session-report"), "Rapport affiché côté enseignant attendu");
    await teacher.screenshot({ path: path.join(artifacts, "teacher-sessions-360.png"), fullPage: true });
    step("rapport de séance envoyé");

    // 9. Le parent lit le rapport et laisse un avis.
    await parent.goto(`${BASE_URL}/parent/reservations/${bookingId}`);
    await expectVisible(parent.locator('[data-testid="booking-status"][data-status="completed"]'), "Statut « terminée » attendu");
    await expectVisible(parent.getByTestId("session-report").getByText("Équations du second degré"), "Rapport visible du parent attendu");
    for (const criterion of ["Ponctualité", "Pédagogie", "Communication", "Professionnalisme"]) {
      await parent.getByRole("group", { name: criterion }).getByText("5", { exact: true }).click();
    }
    await parent.getByLabel("Commentaire (facultatif)").fill("Très bon cours, explications claires.");
    await parent.getByRole("button", { name: "Publier mon avis" }).click();
    await expectVisible(parent.getByTestId("review-summary").getByText("5,0 / 5"), "Avis enregistré attendu");
    await parent.screenshot({ path: path.join(artifacts, "parent-booking-completed-1280.png"), fullPage: true });
    step("avis publié par le parent");

    // 10. L'avis est public sur le profil de l'enseignant.
    await parent.getByRole("link", { name: TEACHER_NAME }).first().click();
    await parent.waitForURL(/\/enseignants\/[0-9a-f-]{36}$/);
    await expectVisible(parent.getByText("Très bon cours, explications claires."), "Avis public attendu");
    step("avis visible sur le profil public");

    assert.deepEqual(pageErrors, [], "erreurs JavaScript dans la page");
    console.log("\nRÉSULTAT : SUCCÈS — parcours complet validé.");
  } catch (error) {
    await parent.screenshot({ path: path.join(artifacts, "failure-parent.png"), fullPage: true }).catch(() => {});
    await teacher.screenshot({ path: path.join(artifacts, "failure-teacher.png"), fullPage: true }).catch(() => {});
    console.error(`\nRÉSULTAT : ÉCHEC — ${error.message}`);
    console.error(`  parent : ${parent.url()}\n  enseignant : ${teacher.url()}`);
    if (pageErrors.length) console.error(`  erreurs page : ${pageErrors.join(" | ")}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
