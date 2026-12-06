import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/strings";
import type { BookingStatus, PaymentStatus, SessionStatus, VerificationStatus } from "@/lib/types";
import { Icon } from "./icons";

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted",
  primary: "bg-primary-soft text-primary-text",
  success: "bg-accent-soft text-accent-text",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-danger-soft text-danger-text",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function VerifiedBadge() {
  return (
    <Badge tone="success">
      <Icon name="shield" size={14} />
      Vérifié
    </Badge>
  );
}

const BOOKING_TONE: Record<BookingStatus, Tone> = {
  pending: "neutral",
  accepted: "warning",
  confirmed: "primary",
  completed: "success",
  declined: "danger",
  cancelled: "danger",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={BOOKING_TONE[status]}>{t.bookingStatus[status]}</Badge>;
}

const SESSION_TONE: Record<SessionStatus, Tone> = {
  scheduled: "neutral",
  in_progress: "primary",
  completed: "success",
  cancelled: "danger",
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return <Badge tone={SESSION_TONE[status]}>{t.sessionStatus[status]}</Badge>;
}

const PAYMENT_TONE: Record<PaymentStatus, Tone> = {
  pending: "warning",
  succeeded: "success",
  failed: "danger",
  refunded: "neutral",
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONE[status]}>{t.paymentStatus[status]}</Badge>;
}

const VERIFICATION_TONE: Record<VerificationStatus, Tone> = {
  unverified: "neutral",
  pending: "warning",
  verified: "success",
  rejected: "danger",
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  return (
    <Badge tone={VERIFICATION_TONE[status]}>
      {status === "verified" && <Icon name="shield" size={14} />}
      {t.verificationStatus[status]}
    </Badge>
  );
}
