// Captures d'écran des pages principales (360 px et 1280 px, thèmes clair et sombre).
// Usage : node e2e/screenshots.mjs [dossier de sortie] [filtre]
// Les sessions sont ouvertes avec des jetons émis par le shell Django (aucun OTP consommé).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { BASE_URL, djangoShell, launchBrowser, loginWithMintedTokens } from "./helpers.mjs";

const out = path.resolve(process.argv[2] || "e2e/test-results/screens");
const filter = process.argv[3];
mkdirSync(out, { recursive: true });

const teacherId = djangoShell(
  "from apps.teachers.models import TeacherProfile; print(TeacherProfile.objects.get(user__email='enseignant1@demo.edulink.test').pk)",
);
// Réservation la plus récente (et son parent) pour illustrer la page de détail.
const [bookingId, bookingParent] = djangoShell(
  "from apps.bookings.models import Booking; b = Booking.objects.select_related('parent__user').order_by('-created_at').first(); print((str(b.pk) + ' ' + b.parent.user.email) if b else 'aucune -')",
).split(" ");
const hasBooking = /^[0-9a-f-]{36}$/.test(bookingId) && bookingParent.endsWith("@demo.edulink.test");

// Conversation la plus récente contenant des messages (fil, liste, signalements).
const [conversationId, conversationParent, conversationTeacher] = djangoShell(
  "from apps.messaging.models import Conversation; c = Conversation.objects.filter(last_message_at__isnull=False).select_related('parent__user', 'teacher__user').order_by('-last_message_at').first(); print(' '.join([str(c.pk), c.parent.user.email, c.teacher.user.email]) if c else 'aucune - -')",
).split(" ");
const hasConversation = /^[0-9a-f-]{36}$/.test(conversationId) && conversationParent.endsWith("@demo.edulink.test");

const ACCOUNTS = {
  public: null,
  parent: "parent@demo.edulink.test",
  teacher: "enseignant1@demo.edulink.test",
  admin: "admin@demo.edulink.test",
  ...(hasBooking ? { bookingParent } : {}),
  ...(hasConversation ? { conversationParent, conversationTeacher } : {}),
};

const SHOTS = [
  ["public", "accueil", "/"],
  ["public", "recherche", "/enseignants?subject=1"],
  ["public", "profil-enseignant", `/enseignants/${teacherId}`],
  ["public", "connexion", "/connexion"],
  ["public", "404", "/page-inexistante"],
  ["parent", "parent-tableau-de-bord", "/parent"],
  ["parent", "parent-enfants", "/parent/enfants"],
  ["parent", "parent-reserver", `/parent/reserver/${teacherId}`],
  ["parent", "parent-reservations", "/parent/reservations"],
  ...(hasBooking ? [["bookingParent", "parent-reservation-detail", `/parent/reservations/${bookingId}`]] : []),
  ["parent", "parent-paiements", "/parent/paiements"],
  ["parent", "parent-profil", "/parent/profil"],
  ["teacher", "enseignant-tableau-de-bord", "/enseignant"],
  ["teacher", "enseignant-profil", "/enseignant/profil"],
  ["teacher", "enseignant-diplomes", "/enseignant/diplomes"],
  ["teacher", "enseignant-disponibilites", "/enseignant/disponibilites"],
  ["teacher", "enseignant-verification", "/enseignant/verification"],
  ["teacher", "enseignant-demandes", "/enseignant/demandes"],
  ["teacher", "enseignant-seances", "/enseignant/seances"],
  ["teacher", "enseignant-revenus", "/enseignant/revenus"],
  ["admin", "admin-indicateurs", "/admin"],
  ["admin", "admin-verifications", "/admin/verifications"],
  ["admin", "admin-utilisateurs", "/admin/utilisateurs"],
  ["admin", "admin-retraits", "/admin/retraits"],
  ["admin", "admin-journal", "/admin/journal"],
  ["admin", "admin-signalements", "/admin/signalements"],
  ["parent", "messagerie-vide", "/parent/messages"],
  ...(hasConversation
    ? [
        ["conversationParent", "messagerie-fil-parent", `/parent/messages?c=${conversationId}`],
        ["conversationParent", "messagerie-liste-parent", "/parent/messages"],
        ["conversationTeacher", "messagerie-fil-enseignant", `/enseignant/messages?c=${conversationId}`],
      ]
    : []),
].filter(([, name]) => !filter || name.includes(filter));

const VARIANTS = [
  { suffix: "360-clair", width: 360, height: 760, colorScheme: "light" },
  { suffix: "360-sombre", width: 360, height: 760, colorScheme: "dark" },
  { suffix: "1280-clair", width: 1280, height: 860, colorScheme: "light" },
  { suffix: "1280-sombre", width: 1280, height: 860, colorScheme: "dark" },
].filter((v) => !process.env.SHOT_VARIANT || v.suffix === process.env.SHOT_VARIANT);

const browser = await launchBrowser();
const problems = [];
for (const variant of VARIANTS) {
  for (const [account, email] of Object.entries(ACCOUNTS)) {
    const shots = SHOTS.filter(([a]) => a === account);
    if (!shots.length) continue;
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      deviceScaleFactor: Number(process.env.SHOT_SCALE || 1),
      colorScheme: variant.colorScheme,
      locale: "fr-FR",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => problems.push(`${account} ${variant.suffix}: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().includes("404")) problems.push(`${account} ${variant.suffix}: ${m.text().slice(0, 200)}`);
    });
    if (email) await loginWithMintedTokens(page, email);
    for (const [, name, url] of shots) {
      await page.goto(BASE_URL + url);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(250);
      // Débordement horizontal = défaut de mise en page sur petit écran.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) problems.push(`${name} ${variant.suffix}: débordement horizontal de ${overflow}px`);
      await page.screenshot({ path: path.join(out, `${name}-${variant.suffix}.png`), fullPage: true });
    }
    await context.close();
  }
}
await browser.close();
console.log(`${SHOTS.length * VARIANTS.length} captures dans ${out}`);
if (problems.length) console.log(`Problèmes détectés :\n- ${[...new Set(problems)].join("\n- ")}`);
