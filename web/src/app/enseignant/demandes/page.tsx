"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Booking, BookingStatus } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { BookingStatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Fact, PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const FILTERS: { value: BookingStatus | ""; label: string }[] = [
  { value: "pending", label: "En attente de ma réponse" },
  { value: "accepted", label: "Acceptées, en attente de paiement" },
  { value: "confirmed", label: "Confirmées (payées)" },
  { value: "declined", label: "Refusées" },
  { value: "cancelled", label: "Annulées" },
  { value: "", label: "Toutes les demandes" },
];

interface RequestCardProps {
  booking: Booking;
  onChanged: () => void;
}

function RequestCard({ booking, onChanged }: RequestCardProps) {
  const toast = useToast();
  const [dialog, setDialog] = useState<"decline" | "cancel" | null>(null);
  const [reason, setReason] = useState("");

  const accept = useAction(async () => {
    await api.bookings.accept(booking.id);
    toast.success("Demande acceptée. Le parent est invité à régler la réservation.");
    onChanged();
  });
  const refuse = useAction(async () => {
    if (dialog === "decline") await api.bookings.decline(booking.id, reason.trim());
    else await api.bookings.cancel(booking.id, reason.trim());
    setDialog(null);
    toast.success(dialog === "decline" ? "Demande refusée." : "Réservation annulée.");
    onChanged();
  });

  const cancellable = (booking.status === "accepted" || booking.status === "confirmed") && booking.sessions.every((s) => s.status === "scheduled");

  return (
    <li className="p-4 sm:p-5" data-testid="request-card">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">
            {booking.subject_name} · {booking.student_name}
            {booking.student_level && <span className="font-normal text-muted"> ({booking.student_level})</span>}
          </p>
          <p className="text-sm text-muted">
            Demande de {booking.parent_name || "un parent"} · {t.bookingKind[booking.kind]} · {t.bookingMode[booking.mode]}
          </p>
        </div>
        <BookingStatusBadge status={booking.status} />
      </div>

      <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        <Fact label={booking.sessions.length > 1 ? `${booking.sessions.length} séances` : "Séance"}>
          <ul className="space-y-0.5 font-normal">
            {booking.sessions.map((s) => (
              <li key={s.id}>
                <span className="font-medium">{formatDateTime(s.starts_at)}</span> <span className="text-muted">· {formatDuration(s.duration_minutes)}</span>
              </li>
            ))}
          </ul>
        </Fact>
        <Fact label="Montant payé par le parent">{formatMoney(booking.total_amount)}</Fact>
        {booking.mode === "home" && <Fact label="Adresse">{booking.home_address || <span className="font-normal text-muted">Communiquée après le paiement</span>}</Fact>}
      </dl>
      {booking.note && (
        <p className="mt-4 rounded-lg bg-surface-2 p-3 text-sm">
          <span className="font-medium">Message du parent : </span>
          {booking.note}
        </p>
      )}
      {booking.status_reason && <p className="mt-3 text-sm text-muted">Motif : {booking.status_reason}</p>}

      <div className="mt-3">
        <FormError error={accept.error} />
      </div>
      {booking.status === "pending" && (
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Button onClick={() => accept.run()} loading={accept.pending}>
            Accepter la demande
          </Button>
          <Button variant="secondary" disabled={accept.pending} onClick={() => { refuse.clearError(); setReason(""); setDialog("decline"); }}>
            Refuser
          </Button>
        </div>
      )}
      {cancellable && (
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => { refuse.clearError(); setReason(""); setDialog("cancel"); }}>
          Annuler la réservation
        </Button>
      )}

      <Modal
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog === "cancel" ? "Annuler cette réservation ?" : "Refuser cette demande ?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              {t.actions.back}
            </Button>
            <Button variant="danger" loading={refuse.pending} onClick={() => refuse.run()}>
              {dialog === "cancel" ? "Confirmer l'annulation" : "Refuser la demande"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {dialog === "cancel"
            ? "Le parent sera prévenu. Si la réservation est payée, un remboursement sera demandé."
            : "Le parent sera prévenu et pourra proposer un autre créneau."}
        </p>
        <Textarea wrapperClassName="mt-4" label="Motif (communiqué au parent)" name="reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. je ne suis pas disponible à cette date." />
        <div className="mt-3">
          <FormError error={refuse.error} />
        </div>
      </Modal>
    </li>
  );
}

export default function RequestsPage() {
  const [status, setStatus] = useState<BookingStatus | "">("pending");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.bookings.list({ as: "teacher", status, page }), [status, page]);

  return (
    <>
      <PageHeader title="Demandes de cours" description="Répondez rapidement : les parents attendent votre accord avant de régler." />
      <Select
        label="Afficher"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value as BookingStatus | "");
          setPage(1);
        }}
        wrapperClassName="mb-4 max-w-sm"
      >
        {FILTERS.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </Select>

      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="inbox" title={status === "pending" ? "Aucune demande en attente" : "Aucune demande dans cette catégorie"}>
          {status === "pending" ? "Vous êtes à jour. Un profil complet et vérifié attire davantage de demandes." : "Modifiez le filtre pour voir vos autres demandes."}
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((booking) => (
              <RequestCard key={booking.id} booking={booking} onChanged={reload} />
            ))}
          </ul>
          <div className="mt-4">
            <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
          </div>
        </>
      )}
    </>
  );
}
