"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReference } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";

/** Recherche rapide de la page d'accueil : matière + commune → /enseignants. */
export function HeroSearch() {
  const router = useRouter();
  const { subjects, communes } = useReference();
  const [subject, setSubject] = useState("");
  const [commune, setCommune] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (subject) params.set("subject", subject);
    if (commune) params.set("commune", commune);
    const query = params.toString();
    router.push(query ? `/enseignants?${query}` : "/enseignants");
  };

  return (
    <div>
      <form
        onSubmit={submit}
        role="search"
        aria-label="Rechercher un enseignant"
        className="grid gap-3 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-4"
      >
        <Select label="Matière" value={subject} onChange={(e) => setSubject(e.target.value)}>
          <option value="">Toutes les matières</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Select label="Commune" value={commune} onChange={(e) => setCommune(e.target.value)}>
          <option value="">Toutes les communes</option>
          {communes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} — {c.city_name}
            </option>
          ))}
        </Select>
        <Button type="submit" size="md">
          <Icon name="search" />
          Rechercher
        </Button>
      </form>
      {subjects.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span>Souvent demandé :</span>
          {subjects
            .filter((s) => ["mathematiques", "francais", "anglais", "physique-chimie"].includes(s.slug))
            .map((s) => (
              <Link key={s.id} href={`/enseignants?subject=${s.id}`} className="font-medium text-primary-text underline-offset-4 hover:underline">
                {s.name}
              </Link>
            ))}
        </p>
      )}
    </div>
  );
}
