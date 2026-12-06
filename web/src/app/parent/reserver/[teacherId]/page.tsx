"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDuration, formatMoney, localInputToIso, sessionPrice } from "@/lib/format";
import { useApi, useReference } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { BookingKind, BookingMode, Child, TeacherDetail } from "@/lib/types";
import { ChildForm } from "@/components/bookings/ChildForm";
import { Alert, ErrorState, FormError } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { PageLoader } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const DURATIONS = [60, 90, 120, 150, 180];
const MIN_LEAD_MS = 2 * 60 * 60 * 1000;

interface Slot {
  key: number;
  startsAt: string; // valeur datetime-local, heure d'Abidjan
  duration: number;
}

const KINDS: { value: BookingKind; text: string }[] = [
  { value: "trial", text: "Une première séance pour faire connaissance." },
  { value: "single", text: "Une séance à la date de votre choix." },
  { value: "package", text: "Deux séances ou plus, planifiées d'avance." },
];

const SHOWN = ["student", "subject", "mode", "note"];

function BookingForm({ teacher, kids, onChildAdded }: { teacher: TeacherDetail; kids: Child[]; onChildAdded: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const { levels, subjects } = useReference();
  const modes: BookingMode[] = [...(teacher.teaches_at_home ? (["home"] as const) : []), ...(teacher.teaches_online ? (["online"] as const) : [])];

  const [student, setStudent] = useState(kids.length === 1 ? kids[0].id : "");
  const [subject, setSubject] = useState(teacher.subjects.length === 1 ? String(teacher.subjects[0].id) : "");
  const [kind, setKind] = useState<BookingKind>("single");
  const [mode, setMode] = useState<BookingMode>(modes[0] ?? "home");
  const [slots, setSlots] = useState<Slot[]>([{ key: 1, startsAt: "", duration: 60 }]);
  const [note, setNote] = useState("");
  const [childModal, setChildModal] = useState(false);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const total = slots.reduce((sum, slot) => sum + sessionPrice(teacher.hourly_rate, slot.duration), 0);
  const fieldError = (name: string) => clientErrors[name] ?? error?.field(name);

  const changeKind = (value: BookingKind) => {
    setKind(value);
    setSlots((current) => {
      if (value !== "package") return current.slice(0, 1);
      return current.length >= 2 ? current : [...current, { key: current[current.length - 1].key + 1, startsAt: "", duration: current[0].duration }];
    });
  };
  const updateSlot = (key: number, changes: Partial<Slot>) => setSlots((current) => current.map((s) => (s.key === key ? { ...s, ...changes } : s)));
  const addSlot = () => setSlots((current) => [...current, { key: current[current.length - 1].key + 1, startsAt: "", duration: current[0].duration }]);
  const removeSlot = (key: number) => setSlots((current) => current.filter((s) => s.key !== key));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!student) problems.student = "Choisissez l'enfant concerné.";
    if (!subject) problems.subject = "Choisissez une matière.";
    slots.forEach((slot) => {
      if (!slot.startsAt) problems[`slot-${slot.key}`] = "Indiquez la date et l'heure.";
      else if (new Date(localInputToIso(slot.startsAt)).getTime() < Date.now() + MIN_LEAD_MS) {
        problems[`slot-${slot.key}`] = "Le créneau doit débuter dans au moins 2 heures.";
      }
    });
    if (kind === "package" && slots.length < 2) problems.sessions = "Une formule plusieurs séances en comporte au moins deux.";
    setClientErrors(problems);
    if (Object.keys(problems).length) return;

    setPending(true);
    setError(undefined);
    try {
      const booking = await api.bookings.create({
        teacher: teacher.id,
        student,
        subject: Number(subject),
        kind,
        mode,
        note: note.trim(),
        sessions: slots.map((slot) => ({ starts_at: localInputToIso(slot.startsAt), duration_minutes: slot.duration })),
      });
      toast.success("Demande envoyée à l'enseignant.");
      router.push(`/parent/reservations/${booking.id}`);
    } catch (e) {
      setError(toApiError(e));
      setPending(false);
    }
  };

  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1fr_300px] lg:gap-8">
        <div className="min-w-0 space-y-6">
          <Card as="section">
            <h2 className="text-lg font-semibold">1. L&apos;élève et la matière</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <Select label="Enfant" name="student" value={student} onChange={(e) => setStudent(e.target.value)} error={fieldError("student")} required>
                  <option value="">Choisir…</option>
                  {kids.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.first_name} {child.last_name}
                      {child.level_name ? ` — ${child.level_name}` : ""}
                    </option>
                  ))}
                </Select>
                <button
                  type="button"
                  onClick={() => setChildModal(true)}
                  className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary-text underline-offset-4 hover:underline"
                >
                  <Icon name="plus" size={15} />
                  Ajouter un enfant
                </button>
              </div>
              <Select
                label="Matière"
                name="subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                error={fieldError("subject")}
                required
                hint="Matières enseignées par ce professeur."
              >
                <option value="">Choisir…</option>
                {teacher.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <Card as="section">
            <h2 className="text-lg font-semibold">2. La formule</h2>
            <fieldset className="mt-4">
              <legend className="sr-only">Type de réservation</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {KINDS.map((k) => (
                  <label
                    key={k.value}
                    className={cn(
                      "cursor-pointer rounded-lg border p-3",
                      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                      kind === k.value ? "border-primary-text bg-primary-soft" : "border-line-strong hover:bg-surface-2",
                    )}
                  >
                    <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => changeKind(k.value)} className="sr-only" />
                    <span className="block text-sm font-semibold">{t.bookingKind[k.value]}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{k.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-5">
              <legend className="mb-2 text-sm font-medium">Lieu du cours</legend>
              <div className="flex flex-wrap gap-2">
                {modes.map((m) => (
                  <label
                    key={m}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm font-medium",
                      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                      mode === m ? "border-primary-text bg-primary-soft" : "border-line-strong hover:bg-surface-2",
                    )}
                  >
                    <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                    <Icon name={m === "home" ? "home" : "screen"} size={17} />
                    {t.bookingMode[m]}
                  </label>
                ))}
              </div>
              <p aria-live="polite" className="mt-1.5 text-[13px] text-danger-text">
                {fieldError("mode")}
              </p>
              {mode === "home" && (
                <p className="text-[13px] text-muted">
                  L&apos;adresse de votre{" "}
                  <Link href="/parent/profil" className="underline underline-offset-2">
                    profil
                  </Link>{" "}
                  n&apos;est transmise à l&apos;enseignant qu&apos;après le paiement.
                </p>
              )}
            </fieldset>
          </Card>

          <Card as="section">
            <h2 className="text-lg font-semibold">3. {slots.length > 1 ? "Les créneaux" : "Le créneau"}</h2>
            <p className="mt-1 text-sm text-muted">Heure d&apos;Abidjan (GMT). Le cours doit débuter dans au moins 2 heures.</p>
            <ul className="mt-4 space-y-4">
              {slots.map((slot, index) => (
                <li key={slot.key} className="grid grid-cols-[1fr_auto] items-start gap-3 sm:grid-cols-[1fr_160px_auto]">
                  <Input
                    wrapperClassName="col-span-2 sm:col-span-1"
                    label={slots.length > 1 ? `Séance ${index + 1} — date et heure` : "Date et heure"}
                    name={`starts_at_${index}`}
                    type="datetime-local"
                    step={900}
                    value={slot.startsAt}
                    onChange={(e) => updateSlot(slot.key, { startsAt: e.target.value })}
                    error={clientErrors[`slot-${slot.key}`]}
                    required
                  />
                  <Select
                    label="Durée"
                    name={`duration_${index}`}
                    value={slot.duration}
                    onChange={(e) => updateSlot(slot.key, { duration: Number(e.target.value) })}
                  >
                    {DURATIONS.map((d) => (
                      <option key={d} value={d}>
                        {formatDuration(d)}
                      </option>
                    ))}
                  </Select>
                  {kind === "package" && slots.length > 2 ? (
                    <Button variant="ghost" className="mt-[26px] px-3" onClick={() => removeSlot(slot.key)} aria-label={`Retirer la séance ${index + 1}`}>
                      <Icon name="trash" />
                    </Button>
                  ) : (
                    <span className="hidden sm:block" />
                  )}
                </li>
              ))}
            </ul>
            <p aria-live="polite" className="mt-2 text-[13px] text-danger-text">
              {fieldError("sessions")}
            </p>
            {kind === "package" && slots.length < 20 && (
              <Button variant="secondary" size="sm" className="mt-2" onClick={addSlot}>
                <Icon name="plus" size={16} />
                Ajouter une séance
              </Button>
            )}
          </Card>

          <Card as="section">
            <h2 className="text-lg font-semibold">4. Message à l&apos;enseignant</h2>
            <Textarea
              wrapperClassName="mt-4"
              label="Message (facultatif)"
              name="note"
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={fieldError("note")}
              placeholder="Chapitres à revoir, difficultés rencontrées, échéance d'examen…"
            />
          </Card>
        </div>

        <aside aria-label="Récapitulatif">
          <Card className="lg:sticky lg:top-24">
            <div className="flex items-center gap-3">
              <Avatar name={teacher.full_name} photo={teacher.photo} size={44} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{teacher.full_name}</p>
                {teacher.is_verified && <VerifiedBadge />}
              </div>
            </div>
            <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Tarif horaire</dt>
                <dd>{formatMoney(teacher.hourly_rate)}</dd>
              </div>
              {slots.map((slot, index) => (
                <div key={slot.key} className="flex justify-between gap-4">
                  <dt className="text-muted">
                    {slots.length > 1 ? `Séance ${index + 1}` : "Séance"} · {formatDuration(slot.duration)}
                  </dt>
                  <dd>{formatMoney(sessionPrice(teacher.hourly_rate, slot.duration))}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t border-line pt-3 text-base font-semibold">
                <dt>Total estimé</dt>
                <dd data-testid="price-preview">{formatMoney(total)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[13px] text-muted">Vous ne payez qu&apos;après l&apos;acceptation de l&apos;enseignant.</p>
            <div className="mt-4">
              <FormError error={error} shownFields={SHOWN} />
            </div>
            <Button type="submit" size="lg" block className="mt-3" loading={pending}>
              Envoyer la demande
            </Button>
          </Card>
        </aside>
      </form>

      {/* Hors du formulaire de réservation : un formulaire ne peut pas en contenir un autre. */}
      <Modal open={childModal} onClose={() => setChildModal(false)} title="Ajouter un enfant">
        {childModal && (
          <ChildForm
            levels={levels}
            subjects={subjects}
            onCancel={() => setChildModal(false)}
            onSaved={(child) => {
              setChildModal(false);
              setStudent(child.id);
              onChildAdded();
            }}
          />
        )}
      </Modal>
    </>
  );
}

export default function BookTeacherPage() {
  const { teacherId } = useParams<{ teacherId: string }>();
  const teacher = useApi(() => api.teachers.get(teacherId), [teacherId]);
  const children = useApi(() => api.parent.children(), []);

  const error = teacher.error ?? children.error;

  return (
    <>
      <nav aria-label="Fil d'Ariane" className="mb-4 text-sm">
        <Link href={`/enseignants/${teacherId}`} className="inline-flex items-center gap-1 font-medium text-primary-text underline-offset-4 hover:underline">
          <span className="rotate-180">
            <Icon name="chevronRight" size={16} />
          </span>
          Retour au profil
        </Link>
      </nav>
      <h1 className="mb-6 text-2xl font-bold sm:text-[28px]">Réserver un cours</h1>

      {(teacher.loading || children.loading) && <PageLoader />}
      {error &&
        (teacher.error?.status === 404 ? (
          <EmptyState icon="search" title="Enseignant introuvable" action={<LinkButton href="/enseignants">Voir les enseignants</LinkButton>}>
            Ce profil n&apos;est plus disponible à la réservation.
          </EmptyState>
        ) : (
          <ErrorState
            error={error}
            onRetry={() => {
              teacher.reload();
              children.reload();
            }}
          />
        ))}
      {teacher.data && children.data && !error && (
        <>
          {!teacher.data.teaches_at_home && !teacher.data.teaches_online && <Alert tone="warning">Cet enseignant n&apos;a pas indiqué de mode de cours.</Alert>}
          <BookingForm teacher={teacher.data} kids={children.data} onChildAdded={children.reload} />
        </>
      )}
    </>
  );
}
