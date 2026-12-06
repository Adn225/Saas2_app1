"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { t } from "@/lib/strings";
import type { Child, ChildInput, Level, Subject } from "@/lib/types";
import { FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";

interface ChildFormProps {
  child?: Child;
  levels: Level[];
  subjects: Subject[];
  onSaved: (child: Child) => void;
  onCancel: () => void;
}

const SHOWN = ["first_name", "last_name", "birth_date", "level", "school_name", "objectives", "parental_consent"];

export function ChildForm({ child, levels, subjects, onSaved, onCancel }: ChildFormProps) {
  const [values, setValues] = useState<ChildInput>({
    first_name: child?.first_name ?? "",
    last_name: child?.last_name ?? "",
    birth_date: child?.birth_date ?? null,
    level: child?.level ?? null,
    school_name: child?.school_name ?? "",
    objectives: child?.objectives ?? "",
    weak_subjects: child?.weak_subjects ?? [],
  });
  const [consent, setConsent] = useState(false);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const set = <K extends keyof ChildInput>(key: K, value: ChildInput[K]) => setValues((v) => ({ ...v, [key]: value }));
  const fieldError = (name: string) => clientErrors[name] ?? error?.field(name);

  const toggleSubject = (id: number) =>
    set("weak_subjects", values.weak_subjects.includes(id) ? values.weak_subjects.filter((x) => x !== id) : [...values.weak_subjects, id]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!values.first_name.trim()) problems.first_name = t.errors.required;
    if (!child && !consent) problems.parental_consent = "Votre consentement est nécessaire pour ajouter un enfant.";
    setClientErrors(problems);
    if (Object.keys(problems).length) return;

    setPending(true);
    setError(undefined);
    try {
      const payload: ChildInput = { ...values, first_name: values.first_name.trim(), birth_date: values.birth_date || null };
      const saved = child
        ? await api.parent.updateChild(child.id, payload)
        : await api.parent.createChild({ ...payload, parental_consent: true });
      onSaved(saved);
    } catch (e) {
      setError(toApiError(e));
      setPending(false);
    }
  };

  // Niveaux regroupés par cycle (Primaire, Collège, Lycée...).
  const cycles = levels.reduce<{ label: string; items: Level[] }[]>((groups, level) => {
    const last = groups[groups.length - 1];
    if (last && last.label === level.cycle_label) last.items.push(level);
    else groups.push({ label: level.cycle_label, items: [level] });
    return groups;
  }, []);

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Prénom" name="first_name" value={values.first_name} onChange={(e) => set("first_name", e.target.value)} error={fieldError("first_name")} required maxLength={60} />
        <Input label="Nom" name="last_name" value={values.last_name} onChange={(e) => set("last_name", e.target.value)} error={fieldError("last_name")} maxLength={60} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Classe" name="level" value={values.level ?? ""} onChange={(e) => set("level", e.target.value ? Number(e.target.value) : null)} error={fieldError("level")}>
          <option value="">Non précisée</option>
          {cycles.map((cycle) => (
            <optgroup key={cycle.label} label={cycle.label}>
              {cycle.items.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
        <Input label="Date de naissance" name="birth_date" type="date" value={values.birth_date ?? ""} onChange={(e) => set("birth_date", e.target.value || null)} error={fieldError("birth_date")} />
      </div>
      <Input label="Établissement" name="school_name" value={values.school_name} onChange={(e) => set("school_name", e.target.value)} error={fieldError("school_name")} maxLength={120} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Matières à renforcer</legend>
        <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 min-[420px]:grid-cols-2">
          {subjects.map((subject) => (
            <Checkbox key={subject.id} label={subject.name} checked={values.weak_subjects.includes(subject.id)} onChange={() => toggleSubject(subject.id)} />
          ))}
        </div>
      </fieldset>
      <Textarea label="Objectifs" name="objectives" rows={3} value={values.objectives} onChange={(e) => set("objectives", e.target.value)} error={fieldError("objectives")} placeholder="Ex. préparer le BEPC, reprendre confiance en mathématiques…" />
      {!child && (
        <Checkbox
          name="parental_consent"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          error={fieldError("parental_consent")}
          label="Je suis le parent ou le tuteur légal de cet enfant et j'autorise EduLink à traiter ces informations pour organiser ses cours."
        />
      )}
      <FormError error={error} shownFields={SHOWN} />
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>
          {t.actions.cancel}
        </Button>
        <Button type="submit" loading={pending}>
          {child ? t.actions.save : "Ajouter l'enfant"}
        </Button>
      </div>
    </form>
  );
}
