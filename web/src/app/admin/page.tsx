"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { formatMoney, formatRating } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Role } from "@/lib/types";
import { ErrorState } from "@/components/ui/Alert";
import { PageHeader, Section } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Spinner";

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-surface px-4 py-4 sm:px-5">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="mt-1 font-display text-xl font-bold sm:text-2xl">{value}</dd>
      {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
    </div>
  );
}

// Grille à filets : le fond de la grille dessine les séparateurs de 1 px entre les cellules.
const GRID = "grid gap-px overflow-hidden rounded-xl border border-line bg-line";

function QueueLink({ href, count, label }: { href: string; count: number; label: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-surface-2 sm:px-5">
        <span className="flex items-center gap-3">
          <span className={count > 0 ? "font-display text-lg font-bold text-warning-text" : "font-display text-lg font-bold text-muted"}>{count}</span>
          <span className="font-medium">{label}</span>
        </span>
        <span className="text-muted">
          <Icon name="chevronRight" />
        </span>
      </Link>
    </li>
  );
}

export default function AdminKpisPage() {
  const { data: k, error, loading, reload } = useApi(() => api.admin.kpis(), []);

  return (
    <>
      <PageHeader title="Indicateurs" description="Activité de la plateforme. Les montants excluent les paiements de test, indiqués séparément." />
      {loading && <Skeleton className="h-64 w-full rounded-xl" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {k && (
        <div className="space-y-8">
          <Section title="À traiter">
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              <QueueLink href="/admin/verifications" count={k.verifications_pending} label="Dossiers enseignants à vérifier" />
              <QueueLink href="/admin/signalements" count={k.safety_reports_open} label="Signalements de conversations à traiter" />
              <QueueLink href="/admin/retraits" count={k.payouts_pending} label="Retraits à verser" />
              <li className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                <span className="font-display text-lg font-bold text-muted">{k.refunds_pending}</span>
                <span className="font-medium">Remboursements demandés</span>
                <span className="text-sm text-muted">(traités hors plateforme)</span>
              </li>
            </ul>
          </Section>

          <Section title="Utilisateurs">
            <dl className={`${GRID} grid-cols-2 lg:grid-cols-3`}>
              <Kpi label="Comptes" value={k.users_total} />
              <Kpi label="Nouveaux (30 j)" value={k.users_new_30d} />
              <Kpi label="Actifs (30 j)" value={k.users_active_30d} />
              <Kpi label="Enseignants publiés" value={k.teachers_published} />
              <Kpi label="Enseignants vérifiés" value={k.teachers_verified} />
              <Kpi
                label="Répartition"
                value={
                  <span className="block font-sans text-sm font-medium leading-snug">
                    {(Object.entries(k.users_by_role) as [Role, number][]).map(([role, n]) => `${t.roles[role] ?? role} ${n}`).join(" · ") || "—"}
                  </span>
                }
              />
            </dl>
          </Section>

          <Section title="Réservations et revenus">
            <dl className={`${GRID} grid-cols-2 lg:grid-cols-4`}>
              <Kpi label="Réservations" value={k.bookings.total} hint={`${k.bookings.pending} en attente`} />
              <Kpi label="Confirmées ou terminées" value={k.bookings.confirmed} />
              <Kpi label="Taux de conversion" value={k.booking_conversion_rate == null ? "—" : `${Math.round(k.booking_conversion_rate * 100)} %`} />
              <Kpi label="Satisfaction parents" value={k.parent_satisfaction == null ? "—" : `${formatRating(k.parent_satisfaction)} / 5`} />
              <Kpi label="Volume d'affaires" value={formatMoney(k.gmv)} />
              <Kpi label="Commissions" value={formatMoney(k.commissions)} />
              <Kpi label="Volume de test (sandbox)" value={formatMoney(k.gmv_test)} hint="Non comptabilisé" />
              <Kpi label="Remboursements à traiter" value={k.refunds_pending} />
            </dl>
          </Section>
        </div>
      )}
    </>
  );
}
