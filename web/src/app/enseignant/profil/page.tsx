"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi, useReference } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Commune, Level, Subject, TeacherOwnProfile } from "@/lib/types";
import { Alert, ErrorState, FormError } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";
import { PageLoader } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const SHOWN = ["full_name", "headline", "bio", "teaching_methods", "years_experience", "hourly_rate", "commune", "languages", "subjects", "levels"];

function toggle(list: number[], id: number) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

interface FormProps {
  profile: TeacherOwnProfile;
  subjects: Subject[];
  levels: Level[];
  communes: Commune[];
  onSaved: (profile: TeacherOwnProfile) => void;
}

function ProfileForm({ profile, subjects, levels, communes, onSaved }: FormProps) {
  const toast = useToast();
  const { user, setUser } = useAuth();
  const [v, setV] = useState({
    full_name: profile.full_name,
    headline: profile.headline,
    bio: profile.bio,
    teaching_methods: profile.teaching_methods,
    years_experience: String(profile.years_experience),
    hourly_rate: profile.hourly_rate ? String(profile.hourly_rate) : "",
    teaches_at_home: profile.teaches_at_home,
    teaches_online: profile.teaches_online,
    languages: profile.languages.join(", "),
    subjects: profile.subjects,
    levels: profile.levels,
    commune: profile.commune ? String(profile.commune) : "",
    service_communes: profile.service_communes,
  });
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);
  const [photoPending, setPhotoPending] = useState(false);

  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => setV((prev) => ({ ...prev, [key]: value }));
  const fieldError = (name: string) => clientErrors[name] ?? error?.field(name);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    const rate = Number(v.hourly_rate || 0);
    if (v.full_name.trim().length < 2) problems.full_name = "Indiquez votre nom complet.";
    if (v.hourly_rate && (rate < 500 || rate > 100000)) problems.hourly_rate = "Le tarif horaire doit être compris entre 500 et 100 000 FCFA.";
    if (!v.teaches_at_home && !v.teaches_online) problems.mode = "Choisissez au moins un mode : à domicile ou en ligne.";
    setClientErrors(problems);
    if (Object.keys(problems).length) return;

    setPending(true);
    setError(undefined);
    try {
      const saved = await api.teacher.updateProfile({
        full_name: v.full_name.trim(),
        headline: v.headline.trim(),
        bio: v.bio.trim(),
        teaching_methods: v.teaching_methods.trim(),
        years_experience: Number(v.years_experience || 0),
        hourly_rate: rate,
        teaches_at_home: v.teaches_at_home,
        teaches_online: v.teaches_online,
        languages: v.languages.split(",").map((x) => x.trim()).filter(Boolean),
        subjects: v.subjects,
        levels: v.levels,
        commune: v.commune ? Number(v.commune) : null,
        service_communes: v.service_communes,
      });
      if (user && saved.full_name !== user.full_name) setUser({ ...user, full_name: saved.full_name });
      onSaved(saved);
      toast.success(saved.is_published ? "Profil enregistré et publié." : "Profil enregistré.");
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  const uploadPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Photo trop volumineuse (5 Mo maximum).");
      return;
    }
    setPhotoPending(true);
    try {
      onSaved(await api.teacher.uploadPhoto(file));
      toast.success("Photo mise à jour.");
    } catch (e) {
      const apiError = toApiError(e);
      toast.error(apiError.field("photo") ?? apiError.message);
    } finally {
      setPhotoPending(false);
    }
  };

  const cycles = levels.reduce<{ label: string; items: Level[] }[]>((groups, level) => {
    const last = groups[groups.length - 1];
    if (last && last.label === level.cycle_label) last.items.push(level);
    else groups.push({ label: level.cycle_label, items: [level] });
    return groups;
  }, []);

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Card as="section">
        <h2 className="text-lg font-semibold">Identité</h2>
        <div className="mt-4 flex items-center gap-4">
          <Avatar name={profile.full_name || "?"} photo={profile.photo} size={64} />
          <div>
            <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold hover:bg-surface-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
              {photoPending ? "Envoi…" : "Changer la photo"}
              <input type="file" accept="image/jpeg,image/png" className="sr-only" disabled={photoPending} onChange={(e) => uploadPhoto(e.target.files?.[0])} />
            </label>
            <p className="mt-1 text-[13px] text-muted">JPG ou PNG, 5 Mo maximum. Facultatif.</p>
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input label="Nom complet" name="full_name" autoComplete="name" value={v.full_name} onChange={(e) => set("full_name", e.target.value)} error={fieldError("full_name")} required maxLength={120} />
          <Input label="Accroche" name="headline" value={v.headline} onChange={(e) => set("headline", e.target.value)} error={fieldError("headline")} maxLength={140} placeholder="Ex. Professeur de mathématiques, collège et lycée" />
        </div>
        <Textarea wrapperClassName="mt-4" label="Présentation" name="bio" rows={5} value={v.bio} onChange={(e) => set("bio", e.target.value)} error={fieldError("bio")} required hint="Votre parcours, votre expérience, les résultats obtenus avec vos élèves." />
        <Textarea wrapperClassName="mt-4" label="Méthode pédagogique" name="teaching_methods" rows={3} value={v.teaching_methods} onChange={(e) => set("teaching_methods", e.target.value)} error={fieldError("teaching_methods")} />
      </Card>

      <Card as="section">
        <h2 className="text-lg font-semibold">Cours proposés</h2>
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-medium">
            Matières <span className="text-danger-text" aria-hidden="true">*</span>
          </legend>
          <div className="grid gap-x-4 gap-y-2.5 min-[420px]:grid-cols-2 lg:grid-cols-3">
            {subjects.map((s) => (
              <Checkbox key={s.id} label={s.name} checked={v.subjects.includes(s.id)} onChange={() => set("subjects", toggle(v.subjects, s.id))} />
            ))}
          </div>
          <p aria-live="polite" className="mt-1.5 text-[13px] text-danger-text">
            {fieldError("subjects")}
          </p>
        </fieldset>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">
            Niveaux <span className="text-danger-text" aria-hidden="true">*</span>
          </legend>
          <div className="space-y-3">
            {cycles.map((cycle) => (
              <div key={cycle.label}>
                <p className="mb-1.5 text-[13px] text-muted">{cycle.label}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                  {cycle.items.map((l) => (
                    <Checkbox key={l.id} label={l.name} checked={v.levels.includes(l.id)} onChange={() => set("levels", toggle(v.levels, l.id))} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p aria-live="polite" className="mt-1.5 text-[13px] text-danger-text">
            {fieldError("levels")}
          </p>
        </fieldset>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Input label="Tarif horaire (FCFA)" name="hourly_rate" type="number" inputMode="numeric" min={500} max={100000} step={100} value={v.hourly_rate} onChange={(e) => set("hourly_rate", e.target.value)} error={fieldError("hourly_rate")} required />
          <Input label="Années d'expérience" name="years_experience" type="number" inputMode="numeric" min={0} max={60} value={v.years_experience} onChange={(e) => set("years_experience", e.target.value)} error={fieldError("years_experience")} />
          <Input label="Langues" name="languages" value={v.languages} onChange={(e) => set("languages", e.target.value)} error={fieldError("languages")} hint="Séparées par des virgules." placeholder="Français, Anglais" />
        </div>
      </Card>

      <Card as="section">
        <h2 className="text-lg font-semibold">Lieu et mode de cours</h2>
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-medium">Mode</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2.5">
            <Checkbox label="À domicile" checked={v.teaches_at_home} onChange={(e) => set("teaches_at_home", e.target.checked)} />
            <Checkbox label="En ligne" checked={v.teaches_online} onChange={(e) => set("teaches_online", e.target.checked)} />
          </div>
          <p aria-live="polite" className="mt-1.5 text-[13px] text-danger-text">
            {clientErrors.mode}
          </p>
        </fieldset>
        <Select wrapperClassName="mt-3 max-w-sm" label="Commune de résidence" name="commune" value={v.commune} onChange={(e) => set("commune", e.target.value)} error={fieldError("commune")} required hint="Seule la commune est affichée, jamais votre adresse.">
          <option value="">Choisir…</option>
          {communes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} — {c.city_name}
            </option>
          ))}
        </Select>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">Communes où vous vous déplacez</legend>
          <div className="grid gap-x-4 gap-y-2.5 min-[420px]:grid-cols-2 lg:grid-cols-3">
            {communes.map((c) => (
              <Checkbox key={c.id} label={c.name} checked={v.service_communes.includes(c.id)} onChange={() => set("service_communes", toggle(v.service_communes, c.id))} />
            ))}
          </div>
        </fieldset>
      </Card>

      <FormError error={error} shownFields={SHOWN} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={pending}>
          {t.actions.save}
        </Button>
        {profile.is_published && (
          <LinkButton href={`/enseignants/${profile.id}`} variant="ghost">
            Voir mon profil public
          </LinkButton>
        )}
      </div>
    </form>
  );
}

export default function TeacherProfilePage() {
  const { subjects, levels, communes, loading: refLoading, error: refError, reload: refReload } = useReference();
  const { data, error, loading, reload, setData } = useApi(() => api.teacher.profile(), []);
  const failure = error ?? refError;

  return (
    <>
      <PageHeader title="Mon profil public" description="Ce que les parents voient avant de vous contacter. Votre téléphone et votre e-mail ne sont jamais affichés." />
      {(loading || refLoading) && <PageLoader />}
      {failure && <ErrorState error={failure} onRetry={() => { reload(); refReload(); }} />}
      {data && !refLoading && !failure && (
        <>
          {data.missing_for_publication.length > 0 ? (
            <Alert tone="warning" className="mb-6" title="Profil non publié">
              Il manque : {data.missing_for_publication.join(", ")}. Votre profil apparaîtra dans la recherche dès qu&apos;il sera complet.
            </Alert>
          ) : (
            <Alert tone="success" className="mb-6" title="Profil publié">
              Votre profil est complet et visible dans la recherche.
            </Alert>
          )}
          <ProfileForm profile={data} subjects={subjects} levels={levels} communes={communes} onSaved={setData} />
        </>
      )}
    </>
  );
}
