"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Booking, TeachingSession } from "@/lib/types";
import { ReportView } from "@/components/bookings/ReportView";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { SessionStatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader, Section } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { ScoreInput } from "@/components/ui/Rating";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

interface Item {
  booking: Booking;
  session: TeachingSession;
}

function EndSessionModal({ item, onClose, onDone }: { item: Item; onClose: () => void; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [clientError, setClientError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) return setClientError("Le code comporte 6 chiffres.");
    setClientError(undefined);
    setPending(true);
    setError(undefined);
    try {
      await api.sessions.end(item.session.id, code);
      onDone();
    } catch (e) {
      setError(toApiError(e));
      setPending(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Terminer la séance">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-muted">
          Demandez au parent de {item.booking.student_name} son code à 6 chiffres : il confirme que le cours a bien eu lieu
          et déclenche votre rémunération.
        </p>
        <Input
          label="Code de confirmation du parent"
          name="code"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="000000"
          className="font-mono text-lg tracking-[0.4em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          error={clientError ?? error?.field("code")}
          required
        />
        <FormError error={error} shownFields={["code"]} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t.actions.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            Valider la fin de séance
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReportModal({ item, onClose, onDone }: { item: Item; onClose: () => void; onDone: () => void }) {
  const [chapters, setChapters] = useState("");
  const [summary, setSummary] = useState("");
  const [homework, setHomework] = useState("");
  const [engagement, setEngagement] = useState(0);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    if (!chapters.trim()) problems.chapters_covered = t.errors.required;
    if (!summary.trim()) problems.summary = t.errors.required;
    if (!engagement) problems.student_engagement = "Évaluez l'implication de l'élève.";
    setClientErrors(problems);
    if (Object.keys(problems).length) return;
    setPending(true);
    setError(undefined);
    try {
      await api.sessions.report(item.session.id, {
        chapters_covered: chapters.trim(),
        summary: summary.trim(),
        homework: homework.trim(),
        student_engagement: engagement,
      });
      onDone();
    } catch (e) {
      setError(toApiError(e));
      setPending(false);
    }
  };

  const fieldError = (name: string) => clientErrors[name] ?? error?.field(name);

  return (
    <Modal open onClose={onClose} title="Rapport de séance">
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-muted">
          {item.booking.subject_name} avec {item.booking.student_name}, {formatDateTime(item.session.starts_at)}. Le rapport est
          transmis au parent.
        </p>
        <Input label="Chapitres abordés" name="chapters_covered" value={chapters} onChange={(e) => setChapters(e.target.value)} error={fieldError("chapters_covered")} required maxLength={255} placeholder="Ex. Fractions, proportionnalité" />
        <Textarea label="Bilan de la séance" name="summary" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} error={fieldError("summary")} required placeholder="Ce qui est acquis, ce qui reste à consolider…" />
        <Textarea label="Travail à faire (facultatif)" name="homework" rows={2} value={homework} onChange={(e) => setHomework(e.target.value)} error={fieldError("homework")} />
        <div>
          <ScoreInput label="Implication de l'élève" name="student_engagement" value={engagement} onChange={setEngagement} />
          <p aria-live="polite" className="mt-1.5 text-[13px] text-danger-text">
            {fieldError("student_engagement")}
          </p>
        </div>
        <FormError error={error} shownFields={["chapters_covered", "summary", "homework", "student_engagement"]} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t.actions.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            Envoyer le rapport
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SessionRow({ item, onEnd, onReport, onChanged }: { item: Item; onEnd: () => void; onReport: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { booking, session } = item;
  const start = useAction(async () => {
    await api.sessions.start(session.id);
    toast.success("Séance démarrée. Bon cours !");
    onChanged();
  });

  return (
    <li className="space-y-3 p-4 sm:p-5" data-testid="teacher-session" data-status={session.status}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="font-semibold">{formatDateTime(session.starts_at)}</p>
          <p className="text-sm text-muted">
            {booking.subject_name} · {booking.student_name}
            {booking.student_level ? ` (${booking.student_level})` : ""} · {formatDuration(session.duration_minutes)} · {t.bookingMode[booking.mode]} · {formatMoney(session.price)}
          </p>
          <p className="text-sm text-muted">
            Parent : {booking.parent_name || "—"}
            {booking.mode === "home" && booking.home_address ? ` · ${booking.home_address}` : ""}
          </p>
        </div>
        <SessionStatusBadge status={session.status} />
      </div>
      {session.status === "scheduled" && (
        <div>
          <Button size="sm" onClick={() => start.run()} loading={start.pending}>
            Démarrer la séance
          </Button>
          <p className="mt-1.5 text-[13px] text-muted">Possible à partir de 30 minutes avant l&apos;heure prévue.</p>
        </div>
      )}
      {session.status === "in_progress" && (
        <Button size="sm" onClick={onEnd}>
          Terminer avec le code du parent
        </Button>
      )}
      {session.status === "completed" && !session.report && (
        <Button size="sm" onClick={onReport}>
          Rédiger le rapport
        </Button>
      )}
      {session.report && <ReportView report={session.report} />}
      <FormError error={start.error} />
    </li>
  );
}

export default function TeacherSessionsPage() {
  const toast = useToast();
  // L'API /sessions/ ne distingue pas le rôle : on part des réservations « en tant qu'enseignant ».
  const confirmed = useApi(() => api.bookings.list({ as: "teacher", status: "confirmed", page_size: 100 }), []);
  const completed = useApi(() => api.bookings.list({ as: "teacher", status: "completed", page_size: 50 }), []);
  const [ending, setEnding] = useState<Item | null>(null);
  const [reporting, setReporting] = useState<Item | null>(null);

  const reload = () => {
    confirmed.reload();
    completed.reload();
  };
  const loading = confirmed.loading || completed.loading;
  const error = confirmed.error ?? completed.error;

  const items: Item[] = [...(confirmed.data?.results ?? []), ...(completed.data?.results ?? [])]
    .flatMap((booking) => booking.sessions.map((session) => ({ booking, session })))
    .sort((a, b) => a.session.starts_at.localeCompare(b.session.starts_at));

  const inProgress = items.filter((i) => i.session.status === "in_progress");
  const scheduled = items.filter((i) => i.session.status === "scheduled");
  const toReport = items.filter((i) => i.session.status === "completed" && !i.session.report);
  const done = items.filter((i) => i.session.status === "completed" && i.session.report).reverse();

  const renderList = (list: Item[]) => (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {list.map((item) => (
        <SessionRow key={item.session.id} item={item} onChanged={reload} onEnd={() => setEnding(item)} onReport={() => setReporting(item)} />
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader title="Séances" description="Démarrez la séance à l'arrivée, terminez-la avec le code du parent, puis rédigez le rapport." />

      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!loading && !error && items.length === 0 && (
        <EmptyState icon="calendar" title="Aucune séance pour le moment">
          Les séances apparaissent ici dès qu&apos;un parent a réglé une réservation que vous avez acceptée.
        </EmptyState>
      )}

      <div className="space-y-10">
        {inProgress.length > 0 && <Section title="En cours">{renderList(inProgress)}</Section>}
        {toReport.length > 0 && (
          <Section title="Rapports à rédiger" description="Le parent attend votre compte rendu.">
            {renderList(toReport)}
          </Section>
        )}
        {scheduled.length > 0 && <Section title="À venir">{renderList(scheduled)}</Section>}
        {done.length > 0 && <Section title="Terminées">{renderList(done)}</Section>}
      </div>

      {ending && (
        <EndSessionModal
          item={ending}
          onClose={() => setEnding(null)}
          onDone={() => {
            const item = ending;
            setEnding(null);
            toast.success("Séance terminée. Pensez à rédiger le rapport.");
            reload();
            setReporting({ booking: item.booking, session: { ...item.session, status: "completed" } });
          }}
        />
      )}
      {reporting && (
        <ReportModal
          item={reporting}
          onClose={() => setReporting(null)}
          onDone={() => {
            setReporting(null);
            toast.success("Rapport envoyé au parent.");
            reload();
          }}
        />
      )}
    </>
  );
}
