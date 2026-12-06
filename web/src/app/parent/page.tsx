"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import { Alert, ErrorState } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { PageHeader, Section } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { SkeletonList } from "@/components/ui/Spinner";

const linkClass = "text-sm font-semibold text-primary-text underline-offset-4 hover:underline";

export default function ParentDashboard() {
  const { user } = useAuth();
  const children = useApi(() => api.parent.children(), []);
  const bookings = useApi(() => api.bookings.list({ as: "parent", page_size: 50 }), []);

  const list = bookings.data?.results ?? [];
  const toPay = list.filter((b) => b.status === "accepted");
  const pending = list.filter((b) => b.status === "pending");
  const toReview = list.filter((b) => b.status === "completed" && !b.review);
  const upcoming = list
    .filter((b) => b.status === "confirmed")
    .flatMap((b) => b.sessions.filter((s) => s.status === "scheduled" || s.status === "in_progress").map((s) => ({ booking: b, session: s })))
    .sort((a, b) => a.session.starts_at.localeCompare(b.session.starts_at))
    .slice(0, 5);

  const firstName = user?.full_name.split(" ")[0];

  return (
    <>
      <PageHeader
        title={firstName ? `Bonjour ${firstName}` : "Bonjour"}
        description="Retrouvez ici les cours de vos enfants et ce qui attend une action de votre part."
        action={
          <LinkButton href="/enseignants">
            <Icon name="search" />
            Trouver un enseignant
          </LinkButton>
        }
      />

      <div className="space-y-10">
        {bookings.error && <ErrorState error={bookings.error} onRetry={bookings.reload} />}

        {(toPay.length > 0 || toReview.length > 0) && (
          <Section title="À faire">
            <ul className="space-y-3">
              {toPay.map((b) => (
                <li key={b.id}>
                  <Alert
                    tone="warning"
                    title={`Paiement attendu : ${b.subject_name} pour ${b.student_name}`}
                    action={
                      <LinkButton href={`/parent/reservations/${b.id}`} size="sm">
                        Régler {formatMoney(b.total_amount)}
                      </LinkButton>
                    }
                  >
                    {b.teacher_name} a accepté votre demande. Réglez la réservation pour la confirmer.
                  </Alert>
                </li>
              ))}
              {toReview.map((b) => (
                <li key={b.id}>
                  <Alert
                    tone="info"
                    title={`Votre avis sur ${b.teacher_name}`}
                    action={
                      <LinkButton href={`/parent/reservations/${b.id}`} size="sm" variant="secondary">
                        Donner mon avis
                      </LinkButton>
                    }
                  >
                    Les cours de {b.subject_name} de {b.student_name} sont terminés.
                  </Alert>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section
          title="Prochaines séances"
          action={
            <Link href="/parent/reservations" className={linkClass}>
              Toutes les réservations
            </Link>
          }
        >
          {bookings.loading && <SkeletonList rows={2} />}
          {bookings.data && upcoming.length === 0 && (
            <EmptyState icon="calendar" title="Aucune séance programmée" action={<LinkButton href="/enseignants" variant="secondary">Chercher un enseignant</LinkButton>}>
              {pending.length > 0
                ? `${pending.length} demande${pending.length > 1 ? "s" : ""} en attente de réponse d'un enseignant.`
                : "Réservez un cours : les séances confirmées apparaîtront ici avec leur code de validation."}
            </EmptyState>
          )}
          {upcoming.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {upcoming.map(({ booking, session }) => (
                <li key={session.id}>
                  <Link href={`/parent/reservations/${booking.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4 hover:bg-surface-2 sm:p-5">
                    <div className="min-w-0">
                      <p className="font-semibold">{formatDateTime(session.starts_at)}</p>
                      <p className="text-sm text-muted">
                        {booking.subject_name} · {booking.student_name} · {booking.teacher_name} · {formatDuration(session.duration_minutes)} · {t.bookingMode[booking.mode]}
                      </p>
                    </div>
                    {session.confirmation_code && (
                      <p className="text-sm">
                        <span className="text-muted">Code de fin de séance </span>
                        <span className="font-mono text-base font-semibold tracking-widest">{session.confirmation_code}</span>
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Mes enfants"
          action={
            <Link href="/parent/enfants" className={linkClass}>
              Gérer
            </Link>
          }
        >
          {children.loading && <SkeletonList rows={1} />}
          {children.error && <ErrorState error={children.error} onRetry={children.reload} />}
          {children.data && children.data.length === 0 && (
            <EmptyState icon="users" title="Ajoutez votre enfant" action={<LinkButton href="/parent/enfants">Ajouter un enfant</LinkButton>}>
              Sa classe et ses objectifs permettent à l&apos;enseignant de préparer un cours adapté.
            </EmptyState>
          )}
          {children.data && children.data.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {children.data.map((child) => (
                <li key={child.id} className="rounded-xl border border-line bg-surface p-4">
                  <p className="font-semibold">
                    {child.first_name} {child.last_name}
                  </p>
                  <p className="text-sm text-muted">{[child.level_name ?? "Classe non précisée", child.school_name].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
