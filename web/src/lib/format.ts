// Formatage : montants en FCFA (XOF entier), dates en français au fuseau d'Abidjan.

export const TIME_ZONE = "Africa/Abidjan";

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** 5000 → « 5 000 FCFA » (espaces insécables). */
export function formatMoney(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `${number.format(amount).replace(/[  \s]/g, " ")} FCFA`;
}

const dateTime = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dateLong = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dateShort = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const timeOnly = new Intl.DateTimeFormat("fr-FR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });

/** « mar. 8 déc. à 16:00 » */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return dateTime.format(new Date(iso)).replace(/,? (\d{2}:\d{2})$/, " à $1");
}

/** « 8 décembre 2026 » */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return dateLong.format(new Date(iso));
}

/** « 08/12/2026 16:00 » — pour les tableaux denses. */
export function formatDateCompact(iso: string | null | undefined): string {
  if (!iso) return "—";
  return dateShort.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso));
}

/** « 16:00:00 » → « 16h00 » */
export function formatClock(time: string): string {
  const [h, m] = time.split(":");
  return `${Number(h)}h${m}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/**
 * Valeur d'un champ datetime-local saisie en heure d'Abidjan → ISO UTC.
 * Abidjan est à UTC+0 toute l'année : la conversion est directe.
 */
export function localInputToIso(value: string): string {
  return `${value.length === 16 ? `${value}:00` : value}Z`;
}

export function formatRating(avg: string | number): string {
  return Number(avg).toFixed(1).replace(".", ",");
}

export function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function sessionPrice(hourlyRate: number, minutes: number): number {
  // Même arrondi que le backend (bookings/services.py : round(rate * minutes / 60)).
  return Math.round((hourlyRate * minutes) / 60);
}

const dayLabel = new Intl.DateTimeFormat("fr-FR", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** « lundi 7 décembre 2026 » — séparateur de jour dans un fil de messages. */
export function formatDay(iso: string): string {
  return dayLabel.format(new Date(iso));
}

/** Clé de jour (AAAA-MM-JJ, fuseau d'Abidjan) pour regrouper des messages. */
export function dayKeyOf(iso: string): string {
  return dayKey.format(new Date(iso));
}
