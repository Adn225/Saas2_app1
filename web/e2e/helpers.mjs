// Outils communs aux scripts e2e (Playwright installé globalement : résolu via NODE_PATH).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");

const here = path.dirname(fileURLToPath(import.meta.url));
export const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";
export const BACKEND_DIR = process.env.E2E_BACKEND_DIR || path.resolve(here, "../../backend");

export async function launchBrowser() {
  const fallback = "/opt/pw-browsers/chromium";
  try {
    return await chromium.launch();
  } catch (error) {
    if (!existsSync(fallback)) throw error;
    return chromium.launch({ executablePath: fallback });
  }
}

/** Exécute du Python dans le shell Django du backend (mode DEBUG) et renvoie la dernière ligne affichée. */
export function djangoShell(code) {
  const output = execFileSync(path.join(BACKEND_DIR, ".venv/bin/python"), ["manage.py", "shell", "-c", code], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DJANGO_DEBUG: "1" },
    encoding: "utf8",
  });
  // Le shell Django affiche d'abord une ligne d'information (« objects imported automatically »).
  return output.trim().split("\n").pop().trim();
}

/**
 * Ramène les séances d'une réservation au moment présent : une séance ne peut démarrer que
 * 30 min avant son heure, alors qu'un créneau se réserve au moins 2 h à l'avance.
 */
export function shiftBookingSessionsToNow(bookingId) {
  if (!/^[0-9a-f-]{36}$/.test(bookingId)) throw new Error(`Identifiant de réservation inattendu : ${bookingId}`);
  return djangoShell(
    [
      "from datetime import timedelta",
      "from django.utils import timezone",
      "from apps.bookings.models import TeachingSession",
      "now = timezone.now()",
      `qs = TeachingSession.objects.filter(booking_id='${bookingId}').order_by('starts_at')`,
      "n = 0",
      "for i, s in enumerate(qs):",
      "    d = s.ends_at - s.starts_at",
      "    s.starts_at = now - timedelta(minutes=5) + i * (d + timedelta(minutes=5))",
      "    s.ends_at = s.starts_at + d",
      "    s.save(update_fields=['starts_at', 'ends_at'])",
      "    n += 1",
      "print(n)",
    ].join("\n"),
  );
}

/**
 * Connexion par code OTP via l'interface (une seule fois par compte et par exécution :
 * renvoi limité à 1/min par identifiant, 10 requêtes OTP par heure et par IP).
 */
export async function loginWithOtp(page, identifier, { acceptTerms = false, next } = {}) {
  if (process.env.E2E_SKIP_OTP === "1") return loginWithMintedTokens(page, identifier, next);
  await page.goto(`${BASE_URL}/connexion${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("E-mail ou numéro de téléphone").fill(identifier);
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  const code = (await page.getByTestId("debug-code").innerText()).trim();
  await page.getByLabel("Code de vérification").fill(code);
  if (acceptTerms) await page.getByRole("checkbox", { name: /Première connexion/ }).check();
  await page.getByRole("button", { name: "Valider et continuer" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/connexion"));
}

/**
 * Mise au point uniquement (E2E_SKIP_OTP=1) : jetons émis par le shell Django et injectés dans
 * localStorage, pour itérer sans consommer le quota OTP (10 requêtes/heure). Le parcours officiel
 * passe par l'écran de connexion.
 */
export async function loginWithMintedTokens(page, email, next) {
  if (!/^[\w.+-]+@demo\.edulink\.test$/.test(email)) throw new Error(`Compte de test inattendu : ${email}`);
  const tokens = djangoShell(
    [
      "import json",
      "from apps.accounts.models import User",
      "from rest_framework_simplejwt.tokens import RefreshToken",
      `u = User.objects.filter(email='${email}').first() or User.objects.create_user(email='${email}')`,
      "r = RefreshToken.for_user(u)",
      "print(json.dumps({'access': str(r.access_token), 'refresh': str(r)}))",
    ].join("\n"),
  );
  await page.goto(`${BASE_URL}/connexion`);
  await page.evaluate((value) => window.localStorage.setItem("edulink.tokens", value), tokens);
  await page.goto(`${BASE_URL}/connexion${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.waitForURL((url) => !url.pathname.startsWith("/connexion"));
}

/** Valeur d'un champ datetime-local (heure d'Abidjan = UTC) à J+days, à l'heure donnée. */
export function futureSlot(days, hour) {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString().slice(0, 16);
}

export function step(label) {
  console.log(`  ✓ ${label}`);
}
