"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatClock, formatDate, formatMoney } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Availability } from "@/lib/types";
import { ErrorState } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { ContactTeacherButton } from "@/components/messaging/ContactTeacherButton";
import { VerifiedBadge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { Pagination } from "@/components/ui/Pagination";
import { RatingSummary, Stars } from "@/components/ui/Rating";
import { PageLoader, Skeleton } from "@/components/ui/Spinner";

function groupByDay(slots: Availability[]) {
  return t.weekdays
    .map((day, index) => ({ day, slots: slots.filter((s) => s.weekday === index) }))
    .filter((group) => group.slots.length > 0);
}

function Reviews({ teacherId }: { teacherId: string }) {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.teachers.reviews(teacherId, page), [teacherId, page]);

  if (loading) return <Skeleton className="h-24 w-full" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || data.results.length === 0) {
    return <p className="text-muted">Cet enseignant n&apos;a pas encore reçu d&apos;avis. Les avis sont déposés par les parents après une réservation terminée.</p>;
  }
  return (
    <>
      <ul className="divide-y divide-line">
        {data.results.map((review) => (
          <li key={review.id} className="py-4 first:pt-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Stars value={Number(review.overall)} />
              <span className="text-sm text-muted">Parent vérifié · {formatDate(review.created_at)}</span>
            </div>
            {review.comment && <p className="mt-2 whitespace-pre-line">{review.comment}</p>}
          </li>
        ))}
      </ul>
      <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
    </>
  );
}

export function TeacherProfile({ id }: { id: string }) {
  const { data: teacher, error, loading, reload } = useApi(() => api.teachers.get(id), [id]);

  if (loading) return <PageLoader />;
  if (error) {
    if (error.status === 404) {
      return (
        <EmptyState icon="search" title="Profil introuvable" action={<LinkButton href="/enseignants">Voir tous les enseignants</LinkButton>}>
          Ce profil n&apos;existe pas ou n&apos;est plus publié.
        </EmptyState>
      );
    }
    return <ErrorState error={error} onRetry={reload} />;
  }
  if (!teacher) return null;

  const place = [teacher.commune_name, teacher.city_name].filter(Boolean).join(", ");
  const days = groupByDay(teacher.availabilities);
  const bookHref = `/parent/reserver/${teacher.id}`;

  return (
    <>
      <nav aria-label="Fil d'Ariane" className="mb-5 text-sm">
        <Link href="/enseignants" className="inline-flex items-center gap-1 font-medium text-primary-text underline-offset-4 hover:underline">
          <span className="rotate-180">
            <Icon name="chevronRight" size={16} />
          </span>
          Tous les enseignants
        </Link>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px] lg:gap-12">
        <div className="min-w-0">
          <header className="flex gap-4 sm:gap-5">
            <Avatar name={teacher.full_name} photo={teacher.photo} size={72} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-2xl font-bold sm:text-[28px]">{teacher.full_name}</h1>
                {teacher.is_verified && <VerifiedBadge />}
              </div>
              {teacher.headline && <p className="mt-1 text-muted">{teacher.headline}</p>}
              <div className="mt-2">
                <RatingSummary avg={teacher.rating_avg} count={teacher.rating_count} />
              </div>
            </div>
          </header>

          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-4">
            <div>
              <dt className="text-[13px] text-muted">Expérience</dt>
              <dd className="mt-0.5 font-medium">
                {teacher.years_experience} an{teacher.years_experience > 1 ? "s" : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted">Zone</dt>
              <dd className="mt-0.5 font-medium">{place || "Non précisée"}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted">Mode</dt>
              <dd className="mt-0.5 font-medium">
                {[teacher.teaches_at_home && "À domicile", teacher.teaches_online && "En ligne"].filter(Boolean).join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted">Langues</dt>
              <dd className="mt-0.5 font-medium">{teacher.languages.join(", ") || "Français"}</dd>
            </div>
          </dl>

          <div className="mt-8 space-y-10">
            <section aria-labelledby="presentation">
              <h2 id="presentation" className="text-lg font-semibold">
                Présentation
              </h2>
              <p className="mt-2 whitespace-pre-line">{teacher.bio}</p>
              {teacher.teaching_methods && (
                <>
                  <h3 className="mt-5 font-semibold">Méthode pédagogique</h3>
                  <p className="mt-1.5 whitespace-pre-line">{teacher.teaching_methods}</p>
                </>
              )}
            </section>

            <section aria-labelledby="matieres">
              <h2 id="matieres" className="text-lg font-semibold">
                Matières et niveaux
              </h2>
              <dl className="mt-2 space-y-2">
                <div className="sm:flex sm:gap-3">
                  <dt className="w-28 shrink-0 text-muted">Matières</dt>
                  <dd className="font-medium">{teacher.subjects.map((s) => s.name).join(", ")}</dd>
                </div>
                <div className="sm:flex sm:gap-3">
                  <dt className="w-28 shrink-0 text-muted">Niveaux</dt>
                  <dd>{teacher.levels.map((l) => l.name).join(", ")}</dd>
                </div>
                {teacher.service_communes.length > 0 && (
                  <div className="sm:flex sm:gap-3">
                    <dt className="w-28 shrink-0 text-muted">Se déplace à</dt>
                    <dd>{teacher.service_communes.map((c) => c.name).join(", ")}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section aria-labelledby="diplomes">
              <h2 id="diplomes" className="text-lg font-semibold">
                Diplômes et qualifications
              </h2>
              {teacher.qualifications.length === 0 ? (
                <p className="mt-2 text-muted">Aucun diplôme renseigné pour le moment.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {teacher.qualifications.map((q) => (
                    <li key={q.id} className="flex gap-3">
                      <span className="mt-0.5 text-muted">
                        <Icon name="graduation" />
                      </span>
                      <div>
                        <p className="font-medium">{q.title}</p>
                        <p className="text-sm text-muted">{[q.institution, q.year].filter(Boolean).join(" · ")}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="disponibilites">
              <h2 id="disponibilites" className="text-lg font-semibold">
                Disponibilités habituelles
              </h2>
              {days.length === 0 ? (
                <p className="mt-2 text-muted">Disponibilités non renseignées : proposez un créneau lors de la réservation.</p>
              ) : (
                <dl className="mt-3 divide-y divide-line border-y border-line">
                  {days.map((group) => (
                    <div key={group.day} className="flex gap-4 py-2.5">
                      <dt className="w-24 shrink-0 font-medium">{group.day}</dt>
                      <dd className="text-muted">
                        {group.slots.map((s) => `${formatClock(s.start_time)} – ${formatClock(s.end_time)}`).join(", ")}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>

            <section aria-labelledby="avis">
              <h2 id="avis" className="mb-3 text-lg font-semibold">
                Avis des parents
              </h2>
              <Reviews teacherId={teacher.id} />
            </section>
          </div>
        </div>

        {/* Encart de réservation : fixe en bas sur mobile, collant à droite sur grand écran. */}
        <aside aria-label="Réserver un cours" className="hidden lg:block">
          <div className="sticky top-24 rounded-xl border border-line bg-surface p-6">
            <p>
              <span className="font-display text-2xl font-bold">{formatMoney(teacher.hourly_rate)}</span>
              <span className="text-muted"> / heure</span>
            </p>
            <LinkButton href={bookHref} size="lg" block className="mt-4">
              Réserver un cours
            </LinkButton>
            <div className="mt-2">
              <ContactTeacherButton teacherId={teacher.id} teacherName={teacher.full_name} block size="lg" label="Contacter l'enseignant" />
            </div>
            <ul className="mt-5 space-y-2.5 text-sm text-muted">
              <li className="flex gap-2.5">
                <Icon name="check" size={16} />
                Aucun paiement avant l&apos;acceptation de l&apos;enseignant
              </li>
              <li className="flex gap-2.5">
                <Icon name="check" size={16} />
                Annulation gratuite jusqu&apos;à 24 h avant la séance
              </li>
              <li className="flex gap-2.5">
                <Icon name="check" size={16} />
                Rapport pédagogique après chaque séance
              </li>
            </ul>
          </div>
        </aside>
      </div>

      <div className="h-20 lg:hidden" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <p className="leading-tight">
          <span className="block font-display text-lg font-bold">{formatMoney(teacher.hourly_rate)}</span>
          <span className="block text-[13px] text-muted">par heure</span>
        </p>
        <div className="flex gap-2">
          <ContactTeacherButton teacherId={teacher.id} teacherName={teacher.full_name} label="Écrire" />
          <LinkButton href={bookHref}>Réserver</LinkButton>
        </div>
      </div>
    </>
  );
}
