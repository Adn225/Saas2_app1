import Link from "next/link";
import { formatDateTime, formatMoney } from "@/lib/format";
import { t } from "@/lib/strings";
import type { Booking } from "@/lib/types";
import { BookingStatusBadge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/icons";

/** Prochaine séance à venir, sinon la première de la réservation. */
export function nextSession(booking: Booking) {
  return booking.sessions.find((s) => s.status === "scheduled" || s.status === "in_progress") ?? booking.sessions[0];
}

export function BookingRow({ booking }: { booking: Booking }) {
  const session = nextSession(booking);
  const count = booking.sessions.length;
  return (
    <li>
      <Link
        href={`/parent/reservations/${booking.id}`}
        className="flex items-center gap-3 p-4 hover:bg-surface-2 sm:p-5"
        data-testid="booking-row"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-semibold">
              {booking.subject_name} · {booking.student_name}
            </p>
            <BookingStatusBadge status={booking.status} />
          </div>
          <p className="mt-0.5 text-sm text-muted">
            Avec {booking.teacher_name} · {t.bookingMode[booking.mode]}
          </p>
          <p className="mt-1 text-sm">
            {session ? formatDateTime(session.starts_at) : "—"}
            {count > 1 && <span className="text-muted"> · {count} séances</span>}
            <span className="text-muted"> · </span>
            <span className="font-medium">{formatMoney(booking.total_amount)}</span>
          </p>
        </div>
        <span className="text-muted">
          <Icon name="chevronRight" />
        </span>
      </Link>
    </li>
  );
}
