"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { useApi, useReference } from "@/lib/hooks";
import type { TeacherPublic, TeacherSearchParams } from "@/lib/types";
import { ErrorState } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Input, Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { Pagination } from "@/components/ui/Pagination";
import { RatingSummary } from "@/components/ui/Rating";
import { SkeletonList } from "@/components/ui/Spinner";

const PAGE_SIZE = 12;
const FILTER_KEYS = ["q", "subject", "level", "commune", "mode", "max_rate", "min_experience", "verified", "ordering"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

function TeacherRow({ teacher }: { teacher: TeacherPublic }) {
  const place = [teacher.commune_name, teacher.city_name].filter(Boolean).join(", ");
  return (
    <li>
      <article className="flex gap-4 p-4 sm:p-5">
        <Avatar name={teacher.full_name} photo={teacher.photo} size={56} className="hidden min-[400px]:flex" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-[17px] font-semibold">
              <Link href={`/enseignants/${teacher.id}`} className="hover:text-primary-text">
                {teacher.full_name}
              </Link>
            </h2>
            {teacher.is_verified && <VerifiedBadge />}
          </div>
          {teacher.headline && <p className="mt-0.5 text-muted">{teacher.headline}</p>}
          <p className="mt-2 text-sm font-medium">{teacher.subjects.map((s) => s.name).join(" · ")}</p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {place && (
              <li className="flex items-center gap-1.5">
                <Icon name="pin" size={15} />
                {place}
              </li>
            )}
            <li className="flex items-center gap-1.5">
              <Icon name="graduation" size={15} />
              {teacher.years_experience} an{teacher.years_experience > 1 ? "s" : ""} d&apos;expérience
            </li>
            {teacher.teaches_at_home && (
              <li className="flex items-center gap-1.5">
                <Icon name="home" size={15} />À domicile
              </li>
            )}
            {teacher.teaches_online && (
              <li className="flex items-center gap-1.5">
                <Icon name="screen" size={15} />
                En ligne
              </li>
            )}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <p>
                <span className="font-display text-lg font-bold">{formatMoney(teacher.hourly_rate)}</span>
                <span className="text-sm text-muted"> / heure</span>
              </p>
              <RatingSummary avg={teacher.rating_avg} count={teacher.rating_count} />
            </div>
            <Link
              href={`/enseignants/${teacher.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
              aria-label={`Voir le profil de ${teacher.full_name}`}
            >
              Voir le profil
              <Icon name="chevronRight" size={16} />
            </Link>
          </div>
        </div>
      </article>
    </li>
  );
}

export function TeacherSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { subjects, levels, communes } = useReference();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? ""])) as Record<FilterKey, string>;
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const activeCount = FILTER_KEYS.filter((key) => key !== "ordering" && filters[key]).length;

  const query: TeacherSearchParams = { ...filters, page: String(page) };
  const { data, error, loading, reload } = useApi(() => api.teachers.search(query), [searchParams.toString()]);

  // Les filtres vivent dans l'URL : partageables, et le bouton « Retour » fonctionne.
  const update = (changes: Partial<Record<FilterKey | "page", string>>) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!("page" in changes)) params.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: "page" in changes });
  };

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[272px_1fr] lg:gap-8">
      <aside aria-label="Filtres de recherche" className="rounded-xl border border-line bg-surface">
        <button
          type="button"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          aria-controls="filtres"
          className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold lg:hidden"
        >
          <span>
            Filtres
            {activeCount > 0 && (
              <span className="ml-2 text-sm font-medium text-primary-text">
                {activeCount} actif{activeCount > 1 ? "s" : ""}
              </span>
            )}
          </span>
          <span className={cn("text-muted transition-transform", filtersOpen && "rotate-180")}>
            <Icon name="chevronDown" />
          </span>
        </button>
        <div id="filtres" className={cn("border-t border-line p-4 lg:block lg:border-t-0 lg:p-5", !filtersOpen && "hidden")}>
          <FilterForm
            key={searchParams.toString()}
            filters={filters}
            subjects={subjects}
            levels={levels}
            communes={communes}
            onChange={update}
            onReset={() => router.replace(pathname)}
            activeCount={activeCount}
          />
        </div>
      </aside>

      <section aria-label="Résultats" aria-busy={loading}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <p className="text-sm text-muted" role="status">
            {data ? `${data.count} enseignant${data.count > 1 ? "s" : ""} trouvé${data.count > 1 ? "s" : ""}` : " "}
          </p>
          <Select
            label="Trier par"
            hideLabel
            value={filters.ordering}
            onChange={(e) => update({ ordering: e.target.value })}
            wrapperClassName="w-60 max-w-full"
            className="h-10 text-sm"
          >
            <option value="">Tri : meilleures notes</option>
            <option value="price">Tri : tarif croissant</option>
            <option value="-price">Tri : tarif décroissant</option>
            <option value="experience">Tri : expérience</option>
          </Select>
        </div>

        {loading && <SkeletonList rows={4} />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {data && data.results.length === 0 && (
          <EmptyState
            icon="search"
            title="Aucun enseignant ne correspond à ces critères"
            action={
              activeCount > 0 && (
                <Button variant="secondary" onClick={() => router.replace(pathname)}>
                  Effacer les filtres
                </Button>
              )
            }
          >
            Essayez d&apos;élargir la recherche : une autre commune, un tarif maximum plus élevé ou les cours en ligne.
          </EmptyState>
        )}
        {data && data.results.length > 0 && (
          <>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {data.results.map((teacher) => (
                <TeacherRow key={teacher.id} teacher={teacher} />
              ))}
            </ul>
            <div className="mt-4">
              <Pagination page={page} count={data.count} pageSize={PAGE_SIZE} onChange={(p) => update({ page: p > 1 ? String(p) : "" })} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

interface FilterFormProps {
  filters: Record<FilterKey, string>;
  subjects: { id: number; name: string }[];
  levels: { id: number; name: string }[];
  communes: { id: number; name: string; city_name: string }[];
  onChange: (changes: Partial<Record<FilterKey, string>>) => void;
  onReset: () => void;
  activeCount: number;
}

function FilterForm({ filters, subjects, levels, communes, onChange, onReset, activeCount }: FilterFormProps) {
  // Champs libres : validés à la soumission (Entrée) ou à la sortie du champ, pas à chaque frappe.
  const [q, setQ] = useState(filters.q);
  const [maxRate, setMaxRate] = useState(filters.max_rate);
  const [minExperience, setMinExperience] = useState(filters.min_experience);

  const commitText = () => {
    if (q !== filters.q || maxRate !== filters.max_rate || minExperience !== filters.min_experience) {
      onChange({ q: q.trim(), max_rate: maxRate, min_experience: minExperience });
    }
  };

  return (
    <form
      role="search"
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        commitText();
      }}
    >
      <Input
        label="Nom ou mot-clé"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onBlur={commitText}
        placeholder="Ex. baccalauréat"
      />
      <Select label="Matière" value={filters.subject} onChange={(e) => onChange({ subject: e.target.value })}>
        <option value="">Toutes les matières</option>
        {subjects.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      <Select label="Niveau" value={filters.level} onChange={(e) => onChange({ level: e.target.value })}>
        <option value="">Tous les niveaux</option>
        {levels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </Select>
      <Select label="Commune" value={filters.commune} onChange={(e) => onChange({ commune: e.target.value })}>
        <option value="">Toutes les communes</option>
        {communes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} — {c.city_name}
          </option>
        ))}
      </Select>
      <Select label="Mode de cours" value={filters.mode} onChange={(e) => onChange({ mode: e.target.value })}>
        <option value="">Domicile ou en ligne</option>
        <option value="home">À domicile</option>
        <option value="online">En ligne</option>
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Tarif max (FCFA/h)"
          type="number"
          inputMode="numeric"
          min={0}
          step={500}
          value={maxRate}
          onChange={(e) => setMaxRate(e.target.value)}
          onBlur={commitText}
          placeholder="5000"
        />
        <Input
          label="Expérience min (ans)"
          type="number"
          inputMode="numeric"
          min={0}
          max={60}
          value={minExperience}
          onChange={(e) => setMinExperience(e.target.value)}
          onBlur={commitText}
          placeholder="0"
        />
      </div>
      <Checkbox
        label="Profils vérifiés uniquement"
        checked={filters.verified === "true"}
        onChange={(e) => onChange({ verified: e.target.checked ? "true" : "" })}
      />
      <div className="flex gap-2 pt-1">
        <Button type="submit" size="sm" className="flex-1">
          Appliquer
        </Button>
        {activeCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            Effacer
          </Button>
        )}
      </div>
    </form>
  );
}
