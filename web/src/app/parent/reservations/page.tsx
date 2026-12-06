"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { BookingStatus } from "@/lib/types";
import { BookingRow } from "@/components/bookings/BookingRow";
import { ErrorState } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";

const STATUSES = Object.keys(t.bookingStatus) as BookingStatus[];

export default function ParentBookingsPage() {
  const [status, setStatus] = useState<BookingStatus | "">("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.bookings.list({ as: "parent", status, page }), [status, page]);

  return (
    <>
      <PageHeader title="Réservations" description="Toutes vos demandes de cours et leur avancement." />
      <Select
        label="Filtrer par statut"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value as BookingStatus | "");
          setPage(1);
        }}
        wrapperClassName="mb-4 max-w-xs"
      >
        <option value="">Tous les statuts</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {t.bookingStatus[s]}
          </option>
        ))}
      </Select>

      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="calendar" title={status ? "Aucune réservation avec ce statut" : "Aucune réservation pour le moment"} action={!status && <LinkButton href="/enseignants">Trouver un enseignant</LinkButton>}>
          {status ? "Modifiez le filtre pour voir vos autres réservations." : "Choisissez un enseignant et proposez-lui un créneau."}
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((booking) => (
              <BookingRow key={booking.id} booking={booking} />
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
