"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDateCompact } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { SafetyParty, SafetyReport, SafetyReportStatus } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Textarea } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const STATUS_TONE: Record<SafetyReportStatus, Tone> = { open: "warning", resolved: "success", dismissed: "neutral" };

function Party({ role, party }: { role: string; party: SafetyParty }) {
  const name = party.name || "Nom non renseigné";
  return (
    <div>
      <dt className="text-[13px] text-muted">{role}</dt>
      <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium">{name}</span>
        {party.status !== "active" && <Badge tone="danger">{t.userStatus[party.status]}</Badge>}
        {/* Recherche pré-remplie : l'agent peut y suspendre le compte. */}
        <Link
          href={`/admin/utilisateurs?q=${encodeURIComponent(party.name)}`}
          className="text-sm font-medium text-primary-text underline underline-offset-4"
          aria-label={`Voir le compte de ${name} dans Utilisateurs`}
        >
          Voir le compte
        </Link>
      </dd>
    </div>
  );
}

function ReportCard({ report, onDecided }: { report: SafetyReport; onDecided: () => void }) {
  const toast = useToast();
  const [decision, setDecision] = useState<"resolved" | "dismissed">("resolved");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();
  const decide = useAction(async () => {
    await api.admin.decideSafetyReport(report.id, decision, note.trim());
    toast.success(decision === "resolved" ? "Signalement marqué comme traité." : "Signalement classé sans suite.");
    onDecided();
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!note.trim()) return setNoteError("Indiquez la suite donnée : la note est conservée au dossier.");
    setNoteError(undefined);
    decide.run();
  };

  return (
    <li className="space-y-4 p-4 sm:p-5" data-testid="safety-report">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">{report.reason_label}</p>
          <p className="text-sm text-muted">
            Signalé par {report.reporter_name} · {formatDateCompact(report.created_at)}
          </p>
        </div>
        <Badge tone={STATUS_TONE[report.status]}>{t.safetyStatus[report.status]}</Badge>
      </div>

      {report.details && (
        <p className="rounded-lg bg-surface-2 p-3 text-sm">
          <span className="font-medium">Précisions de l&apos;auteur : </span>
          <span className="whitespace-pre-line">{report.details}</span>
        </p>
      )}

      <dl className="grid gap-4 sm:grid-cols-2">
        <Party role="Parent" party={report.parent} />
        <Party role="Enseignant" party={report.teacher} />
      </dl>

      <div>
        <h3 className="text-sm font-semibold">
          Extrait de la conversation ({report.messages.length} message{report.messages.length > 1 ? "s" : ""})
        </h3>
        {report.messages.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Aucun message dans ce fil.</p>
        ) : (
          <ol className="mt-2 max-h-80 space-y-2 overflow-y-auto rounded-lg border border-line p-3 text-sm" tabIndex={0} aria-label="Messages du fil signalé">
            {report.messages.map((message) => {
              const reported = message.id === report.reported_message_id;
              return (
                <li key={message.id} className={cn("rounded-md px-2.5 py-1.5", reported && "bg-warning-soft ring-1 ring-warning-text/40")} data-reported={reported || undefined}>
                  <p className="text-[13px] text-muted">
                    <span className="font-semibold text-ink">{message.from === "parent" ? "Parent" : "Enseignant"}</span> ·{" "}
                    {formatDateCompact(message.created_at)}
                    {reported && <span className="ml-2 font-semibold text-warning-text">Message signalé</span>}
                  </p>
                  <p className="whitespace-pre-wrap break-words">{message.body}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {report.status === "open" ? (
        <form onSubmit={submit} noValidate className="space-y-3 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
            <Select label="Décision" name="decision" value={decision} onChange={(e) => setDecision(e.target.value as "resolved" | "dismissed")}>
              <option value="resolved">Traité (mesure prise)</option>
              <option value="dismissed">Classé sans suite</option>
            </Select>
            <Textarea
              label="Note de traitement"
              name="note"
              rows={2}
              required
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={noteError ?? decide.error?.field("note")}
              placeholder="Mesure prise, échange avec les parties, raison du classement…"
            />
          </div>
          <FormError error={decide.error} shownFields={["note"]} />
          <Button type="submit" loading={decide.pending}>
            Enregistrer la décision
          </Button>
        </form>
      ) : (
        <p className="border-t border-line pt-3 text-sm">
          <span className="font-medium">Note de traitement</span>
          {report.handled_at && <span className="text-muted"> · {formatDateCompact(report.handled_at)}</span>}
          <span className="mt-0.5 block whitespace-pre-line">{report.resolution_note || "—"}</span>
        </p>
      )}
    </li>
  );
}

export default function SafetyReportsPage() {
  const [status, setStatus] = useState<SafetyReportStatus>("open");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.admin.safetyReports(status, page), [status, page]);

  return (
    <>
      <PageHeader
        title="Signalements"
        description="Conversations signalées par un parent ou un enseignant. Le signalement est confidentiel : ne le mentionnez jamais à l'autre partie. Un fil n'est consultable ici que parce qu'il a été signalé."
      />
      <Select
        label="File"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value as SafetyReportStatus);
          setPage(1);
        }}
        wrapperClassName="mb-4 max-w-xs"
      >
        <option value="open">À traiter</option>
        <option value="resolved">Traités</option>
        <option value="dismissed">Classés sans suite</option>
      </Select>

      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="flag" title={status === "open" ? "Aucun signalement à traiter" : "Aucun signalement dans cette file"}>
          {status === "open" ? "Les nouveaux signalements apparaîtront ici." : "Changez de file pour consulter d'autres signalements."}
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((report) => (
              <ReportCard key={report.id} report={report} onDecided={reload} />
            ))}
          </ul>
          <div className="mt-4">
            <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
          </div>
        </>
      )}
    </>
  );
}
