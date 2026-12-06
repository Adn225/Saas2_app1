"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Qualification } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

function AddQualification({ onAdded }: { onAdded: () => void }) {
  const [title, setTitle] = useState("");
  const [institution, setInstitution] = useState("");
  const [year, setYear] = useState("");
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!title.trim()) problems.title = t.errors.required;
    if (year && (Number(year) < 1950 || Number(year) > 2100)) problems.year = "Année invalide.";
    setClientErrors(problems);
    if (Object.keys(problems).length) return;
    setPending(true);
    setError(undefined);
    try {
      await api.teacher.createQualification({ title: title.trim(), institution: institution.trim(), year: year ? Number(year) : null });
      setTitle("");
      setInstitution("");
      setYear("");
      onAdded();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <h2 className="text-lg font-semibold">Ajouter un diplôme</h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <Input label="Intitulé" name="title" value={title} onChange={(e) => setTitle(e.target.value)} error={clientErrors.title ?? error?.field("title")} required maxLength={140} placeholder="Ex. Licence de mathématiques" />
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <Input label="Établissement" name="institution" value={institution} onChange={(e) => setInstitution(e.target.value)} error={error?.field("institution")} maxLength={140} placeholder="Ex. Université Félix Houphouët-Boigny" />
          <Input label="Année" name="year" type="number" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} error={clientErrors.year ?? error?.field("year")} placeholder="2018" />
        </div>
        <FormError error={error} shownFields={["title", "institution", "year"]} />
        <Button type="submit" loading={pending}>
          <Icon name="plus" />
          Ajouter
        </Button>
      </form>
    </Card>
  );
}

export default function QualificationsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi(() => api.teacher.qualifications(), []);
  const remove = useAction(async (q: Qualification) => {
    await api.teacher.deleteQualification(q.id);
    toast.success("Diplôme supprimé.");
    reload();
  });

  return (
    <>
      <PageHeader title="Diplômes et qualifications" description="Affichés sur votre profil public. Les justificatifs se déposent dans la rubrique Vérification." />
      <div className="space-y-6">
        {loading && <SkeletonList rows={2} />}
        {error && <ErrorState error={error} onRetry={reload} />}
        <FormError error={remove.error} />
        {data && data.length === 0 && (
          <EmptyState icon="graduation" title="Aucun diplôme renseigné">
            Ajoutez vos diplômes : c&apos;est l&apos;une des premières informations que regardent les parents.
          </EmptyState>
        )}
        {data && data.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <p className="font-semibold">{q.title}</p>
                  <p className="text-sm text-muted">{[q.institution, q.year].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <Button variant="ghost" size="sm" disabled={remove.pending} onClick={() => remove.run(q)} aria-label={`Supprimer ${q.title}`}>
                  <Icon name="trash" size={16} />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <AddQualification onAdded={() => { toast.success("Diplôme ajouté."); reload(); }} />
      </div>
    </>
  );
}
