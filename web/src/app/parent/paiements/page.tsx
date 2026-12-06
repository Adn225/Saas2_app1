"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateCompact, formatMoney } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { ErrorState } from "@/components/ui/Alert";
import { Badge, PaymentStatusBadge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";

export default function PaymentsPage() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.payments.list(page), [page]);

  return (
    <>
      <PageHeader title="Paiements et reçus" description="L'historique de vos règlements. Un reçu numéroté est émis pour chaque paiement réussi." />
      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="card" title="Aucun paiement">
          Vos règlements apparaîtront ici dès votre première réservation payée.
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4 sm:p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{formatMoney(payment.amount)}</p>
                    <PaymentStatusBadge status={payment.status} />
                    {payment.is_test && <Badge tone="warning">Test</Badge>}
                  </div>
                  <p className="mt-0.5 text-sm text-muted">
                    <Link href={`/parent/reservations/${payment.booking}`} className="text-primary-text underline-offset-4 hover:underline">
                      {payment.subject}
                    </Link>{" "}
                    · {payment.method_label} · {formatDateCompact(payment.paid_at ?? payment.created_at)}
                  </p>
                </div>
                <p className="text-sm">
                  {payment.invoice_number ? (
                    <>
                      <span className="text-muted">Reçu n° </span>
                      <span className="font-mono font-medium">{payment.invoice_number}</span>
                    </>
                  ) : (
                    <span className="text-muted">Pas de reçu</span>
                  )}
                </p>
              </li>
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
