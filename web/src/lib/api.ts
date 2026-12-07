// Couche d'accès à l'API EduLink : jetons, rafraîchissement, erreurs et points d'accès typés.
//
// MVP : les jetons JWT sont conservés dans localStorage. Durcissement prévu pour la production :
// cookies httpOnly + SameSite posés par le backend (ou un BFF Next.js), afin que le JavaScript
// de la page n'ait jamais accès au jeton de rafraîchissement.

import { t } from "./strings";
import type {
  AdminPayout,
  AppNotification,
  AuditLog,
  Availability,
  Booking,
  BookingInput,
  BookingStatus,
  ChatMessage,
  Conversation,
  Child,
  ChildInput,
  Commune,
  DocumentType,
  Earnings,
  Kpis,
  Level,
  OtpRequestResponse,
  OtpVerifyResponse,
  Paginated,
  ParentProfile,
  Payment,
  PaymentMethod,
  Payout,
  PayoutOperator,
  PublicReview,
  Qualification,
  Review,
  ReviewInput,
  SafetyReport,
  SafetyReportInput,
  SessionReport,
  SessionReportInput,
  Subject,
  TeacherDetail,
  TeacherOwnProfile,
  TeacherProfileInput,
  TeacherPublic,
  TeacherSearchParams,
  TeachingSession,
  User,
  VerificationCase,
  VerificationDocument,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1").replace(/\/+$/, "");

// ---------------------------------------------------------------------------------------------
// Jetons
// ---------------------------------------------------------------------------------------------

const TOKENS_KEY = "edulink.tokens";
export const AUTH_EVENT = "edulink:auth";

interface Tokens {
  access: string;
  refresh: string;
}

export function getTokens(): Tokens | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TOKENS_KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

export function setTokens(tokens: Tokens | null) {
  if (typeof window === "undefined") return;
  if (tokens) window.localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
  else window.localStorage.removeItem(TOKENS_KEY);
}

function signalLoggedOut() {
  setTokens(null);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_EVENT));
}

// ---------------------------------------------------------------------------------------------
// Erreurs
// ---------------------------------------------------------------------------------------------

export class ApiError extends Error {
  status: number;
  code?: string;
  /** Erreurs rattachées à un champ de formulaire (clé = nom du champ côté API). */
  fieldErrors: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors: Record<string, string[]> = {}, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
  }

  field(name: string): string | undefined {
    return this.fieldErrors[name]?.join(" ");
  }
}

function flatten(value: unknown): string[] {
  if (value == null) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).flatMap(flatten);
  return [String(value)];
}

function statusMessage(status: number): string {
  if (status === 0) return t.errors.network;
  if (status === 401) return t.errors.unauthorized;
  if (status === 403) return t.errors.forbidden;
  if (status === 404) return t.errors.notFound;
  if (status === 413) return t.errors.tooLarge;
  if (status === 429) return t.errors.throttled;
  if (status === 503) return t.errors.unavailable;
  if (status >= 500) return t.errors.server;
  return t.errors.generic;
}

/**
 * Convertit n'importe quelle réponse d'erreur DRF — {detail}, {champ: [messages]}, [messages] —
 * en message utilisateur français + erreurs par champ.
 */
export function parseApiError(status: number, body: unknown): ApiError {
  const fallback = statusMessage(status);
  if (typeof body === "string") {
    // Page HTML d'erreur (500 en mode debug, proxy...) : jamais affichée telle quelle.
    return new ApiError(status, fallback);
  }
  if (Array.isArray(body)) {
    const messages = flatten(body);
    return new ApiError(status, messages.join(" ") || fallback);
  }
  if (body && typeof body === "object") {
    const record = body as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code : undefined;
    const fieldErrors: Record<string, string[]> = {};
    const general: string[] = [];
    for (const [key, value] of Object.entries(record)) {
      if (key === "code" && typeof value === "string") continue;
      const messages = flatten(value);
      if (!messages.length) continue;
      if (key === "detail" || key === "non_field_errors") general.push(...messages);
      else fieldErrors[key] = messages;
    }
    let message = general.join(" ");
    if (status === 429 && !/patienter/i.test(message)) message = t.errors.throttled;
    if (!message) {
      const fields = Object.keys(fieldErrors);
      message = fields.length ? t.errors.validation : fallback;
    }
    return new ApiError(status, message, fieldErrors, code);
  }
  return new ApiError(status, fallback);
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, t.errors.network);
}

/** Message complet pour une alerte : message général + erreurs de champs non affichées ailleurs. */
export function errorSummary(error: ApiError, shownFields: string[] = []): string {
  const extra = Object.entries(error.fieldErrors)
    .filter(([key]) => !shownFields.includes(key))
    .flatMap(([, messages]) => messages);
  if (!extra.length) return error.message;
  if (error.message === t.errors.validation) return extra.join(" ");
  return [error.message, ...extra].join(" ");
}

// ---------------------------------------------------------------------------------------------
// Requêtes
// ---------------------------------------------------------------------------------------------

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
  /** false pour les points d'accès publics : aucun jeton envoyé. */
  auth?: boolean;
}

function buildUrl(path: string, query?: Query): string {
  // Chemin « /api/... » : route interne de l'application Next (même origine), pas l'API distante.
  if (path.startsWith("/api/")) return path;
  const url = new URL(API_URL + path);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

let refreshing: Promise<boolean> | null = null;

/** Un seul rafraîchissement à la fois ; le jeton de rafraîchissement tourne à chaque appel. */
function refreshTokens(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const tokens = getTokens();
      if (!tokens?.refresh) return false;
      try {
        const res = await fetch(buildUrl("/auth/token/refresh/"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh: tokens.refresh }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as { access: string; refresh?: string };
        setTokens({ access: data.access, refresh: data.refresh ?? tokens.refresh });
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function send(path: string, options: RequestOptions, access: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  if (access) headers.Authorization = `Bearer ${access}`;
  try {
    return await fetch(buildUrl(path, options.query), { method: options.method ?? "GET", headers, body });
  } catch {
    throw new ApiError(0, t.errors.network);
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false;
  const tokens = useAuth ? getTokens() : null;
  let res = await send(path, options, tokens?.access ?? null);

  // Jeton d'accès expiré : un seul rafraîchissement, puis déconnexion si l'échec persiste.
  if (res.status === 401 && tokens) {
    const ok = await refreshTokens();
    if (!ok) {
      signalLoggedOut();
      throw new ApiError(401, t.errors.sessionExpired);
    }
    res = await send(path, options, getTokens()?.access ?? null);
    if (res.status === 401) {
      signalLoggedOut();
      throw new ApiError(401, t.errors.sessionExpired);
    }
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = text;
  if ((res.headers.get("content-type") || "").includes("application/json")) {
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
  }
  if (!res.ok) throw parseApiError(res.status, data);
  return data as T;
}

/**
 * Télécharge un fichier protégé (justificatif) avec le jeton, sous forme de Blob.
 * `downloadUrl` est un chemin relatif à l'origine de l'API (ex. /api/v1/verification-documents/<id>/download/).
 */
export async function fetchProtectedBlob(downloadUrl: string): Promise<Blob> {
  const url = new URL(downloadUrl, new URL(API_URL).origin).toString();
  const call = async () => {
    const access = getTokens()?.access;
    try {
      return await fetch(url, { headers: access ? { Authorization: `Bearer ${access}` } : {} });
    } catch {
      throw new ApiError(0, t.errors.network);
    }
  };
  let res = await call();
  if (res.status === 401 && (await refreshTokens())) res = await call();
  if (!res.ok) throw parseApiError(res.status, null);
  return res.blob();
}

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: body ?? {} });
const patch = <T>(path: string, body: unknown) => request<T>(path, { method: "PATCH", body });
const del = (path: string) => request<void>(path, { method: "DELETE" });

// ---------------------------------------------------------------------------------------------
// Points d'accès
// ---------------------------------------------------------------------------------------------

export const api = {
  auth: {
    requestOtp: (identifier: string) =>
      request<OtpRequestResponse>("/auth/otp/request/", { method: "POST", body: { identifier }, auth: false }),
    verifyOtp: (identifier: string, code: string, acceptTerms: boolean) =>
      request<OtpVerifyResponse>("/auth/otp/verify/", {
        method: "POST",
        body: { identifier, code, accept_terms: acceptTerms },
        auth: false,
      }),
    me: () => request<User>("/auth/me/"),
    updateMe: (data: { full_name: string }) => patch<User>("/auth/me/", data),
    addRole: (role: "parent" | "teacher") => post<User>("/auth/me/roles/", { role }),
    logout: (refresh: string) => post<void>("/auth/logout/", { refresh }),
  },

  // Référentiels publics, non paginés (pagination_class = None).
  reference: {
    subjects: () => request<Subject[]>("/education/subjects/", { auth: false }),
    levels: () => request<Level[]>("/education/levels/", { auth: false }),
    communes: () => request<Commune[]>("/geo/communes/", { auth: false }),
  },

  teachers: {
    search: (params: TeacherSearchParams) =>
      request<Paginated<TeacherPublic>>("/teachers/", { query: { ...params, page_size: 12 }, auth: false }),
    get: (id: string) => request<TeacherDetail>(`/teachers/${id}/`, { auth: false }),
    reviews: (id: string, page = 1) =>
      request<Paginated<PublicReview>>(`/teachers/${id}/reviews/`, { query: { page }, auth: false }),
  },

  parent: {
    profile: () => request<ParentProfile>("/parent/profile/"),
    updateProfile: (data: Partial<Pick<ParentProfile, "commune" | "address">>) =>
      patch<ParentProfile>("/parent/profile/", data),
    children: () => request<Child[]>("/parent/children/"),
    createChild: (data: ChildInput) => post<Child>("/parent/children/", data),
    updateChild: (id: string, data: Partial<ChildInput>) => patch<Child>(`/parent/children/${id}/`, data),
    deleteChild: (id: string) => del(`/parent/children/${id}/`),
  },

  bookings: {
    list: (query: { as: "parent" | "teacher"; status?: BookingStatus | ""; page?: number; page_size?: number }) =>
      request<Paginated<Booking>>("/bookings/", { query }),
    get: (id: string) => request<Booking>(`/bookings/${id}/`),
    create: (data: BookingInput) => post<Booking>("/bookings/", data),
    accept: (id: string) => post<Booking>(`/bookings/${id}/accept/`),
    decline: (id: string, reason: string) => post<Booking>(`/bookings/${id}/decline/`, { reason }),
    cancel: (id: string, reason: string) => post<Booking>(`/bookings/${id}/cancel/`, { reason }),
    review: (id: string, data: ReviewInput) => post<Review>(`/bookings/${id}/review/`, data),
  },

  sessions: {
    start: (id: string) => post<TeachingSession>(`/sessions/${id}/start/`),
    end: (id: string, code: string) => post<TeachingSession>(`/sessions/${id}/end/`, { code }),
    report: (id: string, data: SessionReportInput) => post<SessionReport>(`/sessions/${id}/report/`, data),
  },

  payments: {
    list: (page = 1) => request<Paginated<Payment>>("/payments/", { query: { page } }),
    create: (booking: string, method: PaymentMethod, idempotencyKey: string) =>
      request<Payment>("/payments/", {
        method: "POST",
        body: { booking, method },
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    sandboxComplete: (id: string, outcome: "succeeded" | "failed" = "succeeded") =>
      post<Payment>(`/payments/${id}/sandbox-complete/`, { outcome }),
  },

  teacher: {
    profile: () => request<TeacherOwnProfile>("/teacher/profile/"),
    updateProfile: (data: TeacherProfileInput) => patch<TeacherOwnProfile>("/teacher/profile/", data),
    uploadPhoto: (file: File) => {
      const form = new FormData();
      form.append("photo", file);
      return patch<TeacherOwnProfile>("/teacher/profile/", form);
    },
    submitVerification: () => post<TeacherOwnProfile>("/teacher/profile/submit-verification/"),
    qualifications: () => request<Qualification[]>("/teacher/qualifications/"),
    createQualification: (data: Omit<Qualification, "id">) => post<Qualification>("/teacher/qualifications/", data),
    deleteQualification: (id: string) => del(`/teacher/qualifications/${id}/`),
    availabilities: () => request<Availability[]>("/teacher/availabilities/"),
    createAvailability: (data: Omit<Availability, "id">) => post<Availability>("/teacher/availabilities/", data),
    deleteAvailability: (id: string) => del(`/teacher/availabilities/${id}/`),
    documents: () => request<VerificationDocument[]>("/teacher/verification-documents/"),
    uploadDocument: (documentType: DocumentType, file: File) => {
      const form = new FormData();
      form.append("document_type", documentType);
      form.append("file", file);
      return post<VerificationDocument>("/teacher/verification-documents/", form);
    },
    earnings: () => request<Earnings>("/teacher/earnings/"),
    payouts: (page = 1) => request<Paginated<Payout>>("/teacher/payouts/", { query: { page } }),
    requestPayout: (data: { amount: number; operator: PayoutOperator; phone: string }) =>
      post<Payout>("/teacher/payouts/", data),
  },

  messaging: {
    conversations: (as: "parent" | "teacher") =>
      request<Paginated<Conversation>>("/conversations/", { query: { as, page_size: 50 } }),
    conversation: (id: string) => request<Conversation>(`/conversations/${id}/`),
    /** Ouvre (ou retrouve) le fil avec un enseignant — réservé aux parents. */
    open: (teacher: string) => post<Conversation>("/conversations/", { teacher }),
    /** Page 1 = messages les plus récents, en ordre chronologique ; page 2 = plus anciens. */
    messages: (id: string, page = 1) =>
      request<Paginated<ChatMessage>>(`/conversations/${id}/messages/`, { query: { page } }),
    /** Interrogation périodique : uniquement les messages postérieurs à `after` (ISO). */
    messagesAfter: (id: string, after: string) =>
      request<{ results: ChatMessage[] }>(`/conversations/${id}/messages/`, { query: { after } }),
    send: (id: string, body: string) => post<ChatMessage>(`/conversations/${id}/messages/`, { body }),
    markRead: (id: string) => post<void>(`/conversations/${id}/read/`),
    report: (id: string, data: SafetyReportInput) => post<{ detail: string }>(`/conversations/${id}/report/`, data),
  },

  notifications: {
    list: () => request<Paginated<AppNotification>>("/notifications/", { query: { page_size: 15 } }),
    markRead: (id: string) => post<AppNotification>(`/notifications/${id}/read/`),
  },

  admin: {
    kpis: () => request<Kpis>("/backoffice/kpis/"),
    verifications: (status: string, page = 1) =>
      request<Paginated<VerificationCase>>("/backoffice/verifications/", { query: { status, page } }),
    decideVerification: (id: string, decision: "approve" | "reject", note: string) =>
      post<VerificationCase>(`/backoffice/verifications/${id}/decision/`, { decision, note }),
    users: (query: { q?: string; role?: string; page?: number }) =>
      request<Paginated<User>>("/backoffice/users/", { query }),
    setUserStatus: (id: string, status: "active" | "suspended", reason: string) =>
      post<User>(`/backoffice/users/${id}/status/`, { status, reason }),
    payouts: (status: string, page = 1) =>
      request<Paginated<AdminPayout>>("/backoffice/payouts/", { query: { status, page } }),
    decidePayout: (id: string, decision: "paid" | "rejected", note: string) =>
      post<AdminPayout>(`/backoffice/payouts/${id}/decision/`, { decision, note }),
    safetyReports: (status: string, page = 1) =>
      request<Paginated<SafetyReport>>("/backoffice/safety-reports/", { query: { status, page } }),
    decideSafetyReport: (id: string, decision: "resolved" | "dismissed", note: string) =>
      post<SafetyReport>(`/backoffice/safety-reports/${id}/decision/`, { decision, note }),
    auditLogs: (page = 1) => request<Paginated<AuditLog>>("/backoffice/audit-logs/", { query: { page } }),
  },
};
