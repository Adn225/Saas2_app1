// Types alignés sur les sérialiseurs du backend (backend/apps/*/serializers.py et views.py).

export type Role = "parent" | "teacher" | "student" | "school_admin" | "ops_admin" | "super_admin";
export type SpaceRole = "parent" | "teacher" | "admin";

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string;
  country: string | null;
  city: number | null;
  commune: number | null;
  status: "active" | "suspended" | "deactivated";
  roles: Role[];
  created_at: string;
}

export interface OtpRequestResponse {
  detail: string;
  expires_in: number;
  debug_code?: string;
}

export interface OtpVerifyResponse {
  access: string;
  refresh: string;
  created: boolean;
  user: User;
}

export interface Named {
  id: number;
  name: string;
}

export interface Subject extends Named {
  slug: string;
}

export interface Level extends Named {
  cycle: string;
  cycle_label: string;
  order: number;
  exam: string;
  system: number;
}

export interface Commune extends Named {
  city: number;
  city_name: string;
  latitude: number | null;
  longitude: number | null;
}

export interface Qualification {
  id: string;
  title: string;
  institution: string;
  year: number | null;
}

export interface Availability {
  id: string;
  weekday: number; // 0 = lundi
  start_time: string; // HH:MM:SS
  end_time: string;
}

export interface TeacherPublic {
  id: string;
  full_name: string;
  photo: string | null;
  headline: string;
  years_experience: number;
  hourly_rate: number;
  currency: string;
  teaches_at_home: boolean;
  teaches_online: boolean;
  languages: string[];
  subjects: Named[];
  levels: Named[];
  commune_name: string | null;
  city_name: string | null;
  is_verified: boolean;
  rating_avg: string;
  rating_count: number;
  distance_km: number | null;
}

export interface TeacherDetail extends TeacherPublic {
  bio: string;
  teaching_methods: string;
  qualifications: Qualification[];
  availabilities: Availability[];
  service_communes: Named[];
}

export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";

export interface TeacherOwnProfile {
  id: string;
  full_name: string;
  photo: string | null;
  headline: string;
  bio: string;
  teaching_methods: string;
  years_experience: number;
  hourly_rate: number;
  currency: string;
  teaches_at_home: boolean;
  teaches_online: boolean;
  languages: string[];
  subjects: number[];
  levels: number[];
  commune: number | null;
  service_communes: number[];
  verification_status: VerificationStatus;
  is_published: boolean;
  rating_avg: string;
  rating_count: number;
  missing_for_publication: string[];
}

export type TeacherProfileInput = Partial<
  Pick<
    TeacherOwnProfile,
    | "full_name"
    | "headline"
    | "bio"
    | "teaching_methods"
    | "years_experience"
    | "hourly_rate"
    | "teaches_at_home"
    | "teaches_online"
    | "languages"
    | "subjects"
    | "levels"
    | "commune"
    | "service_communes"
  >
>;

export type DocumentType = "identity" | "diploma" | "criminal_record" | "other";

export interface VerificationDocument {
  id: string;
  document_type: DocumentType;
  /** Chemin relatif à l'origine de l'API ; nécessite le jeton (voir api.downloadDocument). */
  download_url: string;
  filename: string;
  status: "pending" | "approved" | "rejected";
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
}

export interface PublicReview {
  id: string;
  overall: string;
  comment: string;
  created_at: string;
}

export interface Review extends PublicReview {
  punctuality: number;
  pedagogy: number;
  communication: number;
  professionalism: number;
}

export interface ReviewInput {
  punctuality: number;
  pedagogy: number;
  communication: number;
  professionalism: number;
  comment: string;
}

export interface ParentProfile {
  id: string;
  commune: number | null;
  address: string;
}

export interface Child {
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  level: number | null;
  level_name: string | null;
  school_name: string;
  objectives: string;
  weak_subjects: number[];
  created_at: string;
}

export interface ChildInput {
  first_name: string;
  last_name: string;
  birth_date: string | null;
  level: number | null;
  school_name: string;
  objectives: string;
  weak_subjects: number[];
  parental_consent?: boolean;
}

export type BookingKind = "trial" | "single" | "package";
export type BookingMode = "home" | "online";
export type BookingStatus = "pending" | "accepted" | "confirmed" | "completed" | "declined" | "cancelled";
export type SessionStatus = "scheduled" | "in_progress" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "succeeded" | "failed" | "refunded";

export interface SessionReport {
  id: string;
  chapters_covered: string;
  summary: string;
  homework: string;
  student_engagement: number;
  created_at: string;
}

export interface SessionReportInput {
  chapters_covered: string;
  summary: string;
  homework: string;
  student_engagement: number;
}

export interface TeachingSession {
  id: string;
  booking: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  /** Prix de la séance en XOF, figé à la réservation. */
  price: number;
  status: SessionStatus;
  started_at: string | null;
  ended_at: string | null;
  confirmation_code: string | null;
  report: SessionReport | null;
  booking_summary: {
    subject: string;
    student: string;
    teacher: string;
    mode: BookingMode;
    status: BookingStatus;
  };
}

export interface Booking {
  id: string;
  kind: BookingKind;
  mode: BookingMode;
  status: BookingStatus;
  status_label: string;
  status_reason: string;
  hourly_rate: number;
  total_amount: number;
  currency: string;
  note: string;
  subject: number;
  subject_name: string;
  student: string;
  student_name: string;
  student_level: string | null;
  teacher_id: string;
  teacher_name: string;
  parent_name: string;
  home_address: string | null;
  my_role: "parent" | "teacher";
  payment_status: PaymentStatus | null;
  sessions: TeachingSession[];
  review: Review | null;
  created_at: string;
}

export interface BookingInput {
  teacher: string;
  student: string;
  subject: number;
  kind: BookingKind;
  mode: BookingMode;
  note: string;
  sessions: { starts_at: string; duration_minutes: number }[];
}

export type PaymentMethod = "wave" | "orange_money" | "mtn_momo" | "moov_money" | "card";

export interface Payment {
  id: string;
  booking: string;
  subject: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  method_label: string;
  status: PaymentStatus;
  checkout_url: string;
  is_test: boolean;
  paid_at: string | null;
  invoice_number: string | null;
  created_at: string;
}

export interface Earnings {
  currency: string;
  gross: number;
  commission: number;
  net: number;
  paid_out: number;
  payout_pending: number;
  available: number;
  completed_sessions: number;
}

export type PayoutOperator = Exclude<PaymentMethod, "card">;

export interface Payout {
  id: string;
  amount: number;
  currency: string;
  operator: PayoutOperator;
  phone: string;
  status: "requested" | "paid" | "rejected";
  note: string;
  processed_at: string | null;
  created_at: string;
}

export interface AdminPayout extends Payout {
  teacher_name: string;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: { booking_id?: string; session_id?: string; conversation_id?: string; as_role?: "parent" | "teacher" };
  read_at: string | null;
  created_at: string;
}

export interface Kpis {
  users_total: number;
  users_new_30d: number;
  users_active_30d: number;
  users_by_role: Partial<Record<Role, number>>;
  teachers_published: number;
  teachers_verified: number;
  verifications_pending: number;
  bookings: { total: number; pending: number; confirmed: number };
  booking_conversion_rate: number | null;
  gmv: number;
  commissions: number;
  gmv_test: number;
  payouts_pending: number;
  refunds_pending: number;
  safety_reports_open: number;
  parent_satisfaction: number | null;
  currency: string;
}

export interface VerificationCase {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  headline: string;
  years_experience: number;
  verification_status: VerificationStatus;
  documents: VerificationDocument[];
  qualifications: Qualification[];
  updated_at: string;
}

export interface AuditLog {
  id: string;
  action: string;
  actor_name: string | null;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TeacherSearchParams {
  q?: string;
  subject?: string;
  level?: string;
  commune?: string;
  mode?: string;
  max_rate?: string;
  min_experience?: string;
  verified?: string;
  ordering?: string;
  page?: string;
}

// --- Messagerie parent ↔ enseignant (backend/apps/messaging) ---

export interface Conversation {
  id: string;
  my_role: "parent" | "teacher";
  other_name: string;
  teacher_id: string;
  /** Aperçu (120 caractères) du dernier message, null si le fil est vide. */
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  /** true dès qu'une réservation payée existe entre les deux : coordonnées autorisées. */
  contacts_unlocked: boolean;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  body: string;
  mine: boolean;
  created_at: string;
}

export type SafetyReason = "inappropriate" | "harassment" | "off_platform" | "child_safety" | "other";
export type SafetyReportStatus = "open" | "resolved" | "dismissed";

export interface SafetyReportInput {
  reason: SafetyReason;
  details: string;
  message?: string | null;
}

export interface SafetyParty {
  id: string;
  name: string;
  status: User["status"];
}

export interface SafetyReport {
  id: string;
  reason: SafetyReason;
  reason_label: string;
  details: string;
  status: SafetyReportStatus;
  reporter_name: string;
  parent: SafetyParty;
  teacher: SafetyParty;
  reported_message_id: string | null;
  messages: { id: string; from: "parent" | "teacher"; body: string; created_at: string }[];
  resolution_note: string;
  handled_at: string | null;
  created_at: string;
}
