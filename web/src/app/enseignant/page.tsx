"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { VerificationBadge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { PageHeader, Section } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton, SkeletonList } from "@/components/ui/Spinner";

const linkClass = "text-sm font-semibold text-primary-text underline-offset-4 hover:underline";
const PROFILE_FIELDS = 6; // champs exigés pour la publication (voir missing_for_publication côté API)

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-surface px-4 py-4 sm:px-5">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="mt-1 font-display text-xl font-bold sm:text-2xl">{value}</dd>
      {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
    </div>
  );
}

export default function TeacherDashboard() {
  const { user } = useAuth();
  const profile = useApi(() => api.teacher.profile(), []);
  const earnings = useApi(() => api.teacher.earnings(), []);
  const pending = useApi(() => api.bookings.list({ as: "teacher", status: "pending", page_size: 5 }), []);
  const confirmed = useApi(() => api.bookings.list({ as: "teacher", status: "confirmed", page_size: 100 }), []);

  const upcoming = (confirmed.data?.results ?? [])
    .flatMap((b) => b.sessions.filter((s) => s.status === "scheduled" || s.status === "in_progress").map((s) => ({ booking: b, session: s })))
    .sort((a, b) => a.session.starts_at.localeCompare(b.session.starts_at))
    .slice(0, 5);

  const p = profile.data;
  const missing = p?.missing_for_publication ?? [];
  const completeness = Math.round(((PROFILE_FIELDS - missing.length) / PROFILE_FIELDS) * 100);
  const firstName = user?.full_name.split(" ")[0];

  return (
    <>
      <PageHeader title={firstName ? `Bonjour ${firstName}` : "Bonjour"} description="Vos demandes, vos prochaines séances et vos revenus en un coup d'œil." />

      <div className="space-y-10">
        {profile.error && <ErrorState error={profile.error} onRetry={profile.reload} />}
        {profile.loading && <Skeleton className="h-28 w-full rounded-xl" />}

        {p && (
          <section aria-labelledby="profile-state" className="rounded-xl border border-line bg-surface p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="profile-state" className="text-lg font-semibold">
                Mon profil
              </h2>
              <VerificationBadge status={p.verification_status} />
            </div>
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="font-medium">{p.is_published ? "Profil publié et visible des parents" : "Profil non publié"}</span>
                <span className="text-muted">{completeness} %</span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"
                role="progressbar"
                aria-label="Complétude du profil"
                aria-valuenow={completeness}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className={missing.length ? "h-full rounded-full bg-primary" : "h-full rounded-full bg-accent"} style={{ width: `${completeness}%` }} />
              </div>
            </div>
            {missing.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">
                  À compléter pour apparaître dans la recherche : <span className="font-medium text-ink">{missing.join(", ")}</span>.
                </p>
                <LinkButton href="/enseignant/profil" size="sm">
                  Compléter mon profil
                </LinkButton>
              </div>
            )}
            {(p.verification_status === "unverified" || p.verification_status === "rejected") && (
              <Alert
                className="mt-4"
                tone={p.verification_status === "rejected" ? "danger" : "info"}
                title={p.verification_status === "rejected" ? "Votre dossier a été refusé" : "Faites vérifier votre profil"}
                action={
                  <LinkButton href="/enseignant/verification" size="sm" variant="secondary">
                    {p.verification_status === "rejected" ? "Voir le motif et corriger" : "Envoyer mes justificatifs"}
                  </LinkButton>
                }
              >
                Les profils vérifiés apparaissent en premier dans la recherche et inspirent confiance aux familles.
              </Alert>
            )}
            {p.verification_status === "pending" && <p className="mt-4 text-sm text-muted">Votre dossier est en cours d&apos;examen par notre équipe.</p>}
          </section>
        )}

        <Section
          title="Revenus"
          action={
            <Link href="/enseignant/revenus" className={linkClass}>
              Détail et retraits
            </Link>
          }
        >
          {earnings.loading && <Skeleton className="h-24 w-full rounded-xl" />}
          {earnings.error && <ErrorState error={earnings.error} onRetry={earnings.reload} />}
          {earnings.data && (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
              <Stat label="Disponible" value={formatMoney(earnings.data.available)} />
              <Stat label="Gains nets" value={formatMoney(earnings.data.net)} />
              <Stat label="Retraits en cours" value={formatMoney(earnings.data.payout_pending)} />
              <Stat label="Séances réalisées" value={earnings.data.completed_sessions} />
            </dl>
          )}
        </Section>

        <Section
          title="Demandes en attente"
          action={
            <Link href="/enseignant/demandes" className={linkClass}>
              Toutes les demandes
            </Link>
          }
        >
          {pending.loading && <SkeletonList rows={2} />}
          {pending.error && <ErrorState error={pending.error} onRetry={pending.reload} />}
          {pending.data && pending.data.results.length === 0 && (
            <EmptyState icon="inbox" title="Aucune demande en attente">
              Les nouvelles demandes des parents apparaîtront ici.
            </EmptyState>
          )}
          {pending.data && pending.data.results.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {pending.data.results.map((b) => (
                <li key={b.id}>
                  <Link href="/enseignant/demandes" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4 hover:bg-surface-2 sm:p-5">
                    <div>
                      <p className="font-semibold">
                        {b.subject_name} · {b.student_name}
                        {b.student_level && <span className="font-normal text-muted"> ({b.student_level})</span>}
                      </p>
                      <p className="text-sm text-muted">
                        {b.sessions[0] && formatDateTime(b.sessions[0].starts_at)} · {t.bookingMode[b.mode]}
                      </p>
                    </div>
                    <p className="font-semibold">{formatMoney(b.total_amount)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Prochaines séances"
          action={
            <Link href="/enseignant/seances" className={linkClass}>
              Toutes les séances
            </Link>
          }
        >
          {confirmed.loading && <SkeletonList rows={2} />}
          {confirmed.error && <ErrorState error={confirmed.error} onRetry={confirmed.reload} />}
          {confirmed.data && upcoming.length === 0 && (
            <EmptyState icon="calendar" title="Aucune séance à venir">
              Les séances confirmées et payées par les parents s&apos;affichent ici.
            </EmptyState>
          )}
          {upcoming.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {upcoming.map(({ booking, session }) => (
                <li key={session.id}>
                  <Link href="/enseignant/seances" className="block p-4 hover:bg-surface-2 sm:p-5">
                    <p className="font-semibold">{formatDateTime(session.starts_at)}</p>
                    <p className="text-sm text-muted">
                      {booking.subject_name} · {booking.student_name} · {formatDuration(session.duration_minutes)} · {t.bookingMode[booking.mode]}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
