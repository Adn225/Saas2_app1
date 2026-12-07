"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Booking } from "@/lib/types";
import { BookingTimeline } from "@/components/bookings/BookingTimeline";
import { PaymentPanel } from "@/components/bookings/PaymentPanel";
import { ReportView } from "@/components/bookings/ReportView";
import { ReviewForm } from "@/components/bookings/ReviewForm";
import { ContactTeacherButton } from "@/components/messaging/ContactTeacherButton";
import { Alert, ErrorState, FormError } from "@/components/ui/Alert";
import { BookingStatusBadge, SessionStatusBadge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, Fact } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { Stars } from "@/components/ui/Rating";
import { PageLoader } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

function CancelBooking({ booking, onDone }: { booking: Booking; onDone: (b: Booking) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const cancel = useAction(async () => {
    onDone(await api.bookings.cancel(booking.id, reason.trim()));
    setOpen(false);
  });

  return (
    <>
      <Button variant="secondary" onClick={() => { cancel.clearError(); setOpen(true); }}>
        Annuler la réservation
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Annuler cette réservation ?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Conserver
            </Button>
            <Button variant="danger" loading={cancel.pending} onClick={() => cancel.run()}>
              Confirmer l&apos;annulation
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {booking.status === "confirmed"
            ? "L'annulation est gratuite jusqu'à 24 h avant la première séance. Un remboursement sera alors demandé pour vous."
            : "L'enseignant sera prévenu. Aucun montant n'a été débité."}
        </p>
        <Textarea wrapperClassName="mt-4" label="Motif (facultatif)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
        <div className="mt-3">
          <FormError error={cancel.error} />
        </div>
      </Modal>
    </>
  );
}

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data: booking, error, loading, reload, setData } = useApi(() => api.bookings.get(id), [id]);

  if (loading) return <PageLoader />;
  if (error) {
    if (error.status === 404) {
      return (
        <EmptyState icon="calendar" title="Réservation introuvable" action={<LinkButton href="/parent/reservations">Mes réservations</LinkButton>}>
          Cette réservation n&apos;existe pas ou n&apos;est pas rattachée à votre compte.
        </EmptyState>
      );
    }
    return <ErrorState error={error} onRetry={reload} />;
  }
  if (!booking) return null;

  const cancellable = ["pending", "accepted", "confirmed"].includes(booking.status) && booking.sessions.every((s) => s.status === "scheduled");

  return (
    <>
      <nav aria-label="Fil d'Ariane" className="mb-4 text-sm">
        <Link href="/parent/reservations" className="inline-flex items-center gap-1 font-medium text-primary-text underline-offset-4 hover:underline">
          <span className="rotate-180">
            <Icon name="chevronRight" size={16} />
          </span>
          Réservations
        </Link>
      </nav>

      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-2xl font-bold sm:text-[28px]">
            {booking.subject_name} pour {booking.student_name}
          </h1>
          <span data-testid="booking-status" data-status={booking.status}>
            <BookingStatusBadge status={booking.status} />
          </span>
        </div>
        <p className="mt-1.5 text-muted">
          Avec{" "}
          <Link href={`/enseignants/${booking.teacher_id}`} className="font-medium text-primary-text underline-offset-4 hover:underline">
            {booking.teacher_name}
          </Link>{" "}
          · {t.bookingKind[booking.kind]} · {t.bookingMode[booking.mode]}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px] lg:gap-8">
        <div className="min-w-0 space-y-6">
          {booking.status === "pending" && (
            <Alert tone="info" title="Demande envoyée">
              {booking.teacher_name} doit confirmer sa disponibilité. Vous serez prévenu dès sa réponse ; aucun paiement
              n&apos;est demandé avant.
            </Alert>
          )}
          {booking.status === "accepted" && <PaymentPanel booking={booking} onPaid={() => { toast.success("Paiement confirmé. Votre réservation est validée."); reload(); }} />}
          {booking.status === "confirmed" && (
            <Alert tone="success" title="Réservation confirmée et payée">
              À la fin de chaque séance, communiquez à l&apos;enseignant le code à 6 chiffres affiché ci-dessous : il
              atteste que le cours a bien eu lieu.
            </Alert>
          )}
          {booking.status === "completed" && !booking.review && <ReviewForm booking={booking} onDone={() => { toast.success("Merci, votre avis a été publié."); reload(); }} />}
          {booking.review && (
            <Card>
              <h2 className="text-lg font-semibold">Votre avis</h2>
              <div className="mt-2 flex items-center gap-3" data-testid="review-summary">
                <Stars value={Number(booking.review.overall)} size={18} />
                <span className="font-semibold">{Number(booking.review.overall).toFixed(1).replace(".", ",")} / 5</span>
              </div>
              {booking.review.comment && <p className="mt-2 whitespace-pre-line">{booking.review.comment}</p>}
            </Card>
          )}

          <section aria-labelledby="sessions-title">
            <h2 id="sessions-title" className="mb-3 text-lg font-semibold">
              {booking.sessions.length > 1 ? `Séances (${booking.sessions.length})` : "Séance"}
            </h2>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {booking.sessions.map((session) => (
                <li key={session.id} className="space-y-3 p-4 sm:p-5" data-testid="session-item">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div>
                      <p className="font-semibold">{formatDateTime(session.starts_at)}</p>
                      <p className="text-sm text-muted">
                        {formatDuration(session.duration_minutes)} · {formatMoney(session.price)}
                      </p>
                    </div>
                    <SessionStatusBadge status={session.status} />
                  </div>
                  {session.confirmation_code && session.status !== "completed" && session.status !== "cancelled" && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary-soft px-3.5 py-3">
                      <p className="text-sm">
                        <span className="font-medium">Code de fin de séance</span>
                        <span className="block text-[13px] text-muted">À donner à l&apos;enseignant une fois le cours terminé.</span>
                      </p>
                      <p className="font-mono text-2xl font-semibold tracking-[0.25em]" data-testid="confirmation-code">
                        {session.confirmation_code}
                      </p>
                    </div>
                  )}
                  {session.report && <ReportView report={session.report} />}
                  {session.status === "completed" && !session.report && <p className="text-sm text-muted">Le rapport pédagogique sera disponible prochainement.</p>}
                </li>
              ))}
            </ul>
          </section>

          <Card>
            <h2 className="text-lg font-semibold">Détails</h2>
            <dl className="mt-3 grid gap-4 sm:grid-cols-2">
              <Fact label="Élève">
                {booking.student_name}
                {booking.student_level && <span className="font-normal text-muted"> · {booking.student_level}</span>}
              </Fact>
              <Fact label="Tarif horaire">{formatMoney(booking.hourly_rate)}</Fact>
              <Fact label="Montant total">{formatMoney(booking.total_amount)}</Fact>
              <Fact label="Paiement">{booking.payment_status ? t.paymentStatus[booking.payment_status] : "Non réglé"}</Fact>
              {booking.mode === "home" && (
                <Fact label="Adresse du cours">
                  {booking.home_address || (
                    <Link href="/parent/profil" className="text-primary-text underline underline-offset-4">
                      À renseigner dans votre profil
                    </Link>
                  )}
                </Fact>
              )}
              {booking.note && <Fact label="Votre message">{booking.note}</Fact>}
            </dl>
          </Card>

          <div className="flex flex-wrap gap-2">
            <ContactTeacherButton teacherId={booking.teacher_id} teacherName={booking.teacher_name} label="Écrire à l'enseignant" />
            {cancellable && <CancelBooking booking={booking} onDone={(b) => { setData(b); toast.success("Réservation annulée."); }} />}
          </div>
        </div>

        <aside aria-label="Suivi">
          <Card className="lg:sticky lg:top-24">
            <h2 className="mb-4 font-semibold">Suivi</h2>
            <BookingTimeline booking={booking} />
          </Card>
        </aside>
      </div>
    </>
  );
}
