"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { VerificationCase } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Badge, VerificationBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { DocumentLink } from "@/components/ui/DocumentLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

function CaseCard({ item, onDecided }: { item: VerificationCase; onDecided: () => void }) {
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();

  const approve = useAction(async () => {
    await api.admin.decideVerification(item.id, "approve", "");
    toast.success(`Profil de ${item.full_name || "l'enseignant"} vérifié.`);
    onDecided();
  });
  const reject = useAction(async () => {
    await api.admin.decideVerification(item.id, "reject", note.trim());
    setRejecting(false);
    toast.success("Dossier refusé. L'enseignant est prévenu.");
    onDecided();
  });

  const submitReject = () => {
    if (!note.trim()) return setNoteError("Indiquez le motif du refus : il est transmis à l'enseignant.");
    setNoteError(undefined);
    reject.run();
  };

  return (
    <li className="p-4 sm:p-5" data-testid="verification-case">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">{item.full_name || "Nom non renseigné"}</p>
          <p className="text-sm text-muted">{[item.email, item.phone].filter(Boolean).join(" · ")}</p>
          <p className="mt-1 text-sm">
            {item.headline || "Pas d'accroche"} · {item.years_experience} an{item.years_experience > 1 ? "s" : ""} d&apos;expérience
          </p>
        </div>
        <div className="text-right">
          <VerificationBadge status={item.verification_status} />
          <p className="mt-1 text-[13px] text-muted">Mis à jour le {formatDate(item.updated_at)}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold">Justificatifs ({item.documents.length})</h3>
          {item.documents.length === 0 ? (
            <p className="mt-1 text-sm text-muted">Aucun document.</p>
          ) : (
            <ul className="mt-2 space-y-2.5">
              {item.documents.map((doc) => (
                <li key={doc.id} className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{t.documentType[doc.document_type]}</span>
                    <Badge tone={doc.status === "approved" ? "success" : doc.status === "rejected" ? "danger" : "warning"}>{t.documentStatus[doc.status]}</Badge>
                  </div>
                  <DocumentLink downloadUrl={doc.download_url} filename={doc.filename} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-sm font-semibold">Diplômes déclarés ({item.qualifications.length})</h3>
          {item.qualifications.length === 0 ? (
            <p className="mt-1 text-sm text-muted">Aucun diplôme déclaré.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {item.qualifications.map((q) => (
                <li key={q.id}>
                  <span className="font-medium">{q.title}</span>
                  <span className="text-muted"> {[q.institution, q.year].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {item.verification_status === "pending" && (
        <>
          <div className="mt-3">
            <FormError error={approve.error} />
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Button onClick={() => approve.run()} loading={approve.pending}>
              Valider le dossier
            </Button>
            <Button variant="secondary" disabled={approve.pending} onClick={() => { reject.clearError(); setNote(""); setNoteError(undefined); setRejecting(true); }}>
              Refuser
            </Button>
          </div>
        </>
      )}

      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Refuser ce dossier"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejecting(false)}>
              {t.actions.cancel}
            </Button>
            <Button variant="danger" loading={reject.pending} onClick={submitReject}>
              Refuser le dossier
            </Button>
          </>
        }
      >
        <Textarea label="Motif du refus" name="note" rows={4} required maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} error={noteError ?? reject.error?.field("note")} hint="Communiqué à l'enseignant pour qu'il puisse corriger son dossier." />
        <div className="mt-3">
          <FormError error={reject.error} shownFields={["note"]} />
        </div>
      </Modal>
    </li>
  );
}

export default function VerificationsPage() {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.admin.verifications(status, page), [status, page]);

  return (
    <>
      <PageHeader title="Vérification des enseignants" description="Contrôlez la pièce d'identité et les diplômes avant d'attribuer le badge « Vérifié ». Chaque décision est journalisée." />
      <Select label="File" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} wrapperClassName="mb-4 max-w-xs">
        <option value="pending">À vérifier</option>
        <option value="verified">Vérifiés</option>
        <option value="rejected">Refusés</option>
        <option value="unverified">Non soumis</option>
      </Select>

      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="shield" title={status === "pending" ? "Aucun dossier en attente" : "Aucun dossier dans cette file"}>
          {status === "pending" ? "Tous les dossiers soumis ont été traités." : "Changez de file pour consulter d'autres dossiers."}
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((item) => (
              <CaseCard key={item.id} item={item} onDecided={reload} />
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
