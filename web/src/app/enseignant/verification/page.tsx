"use client";

import { useRef, useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { DocumentType, VerificationDocument } from "@/lib/types";
import { Alert, ErrorState, FormError } from "@/components/ui/Alert";
import { Badge, VerificationBadge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
import { DocumentLink } from "@/components/ui/DocumentLink";
import { Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { PageLoader } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const TYPES = Object.keys(t.documentType) as DocumentType[];
const REQUIRED: DocumentType[] = ["identity", "diploma"];
const DOC_TONE: Record<VerificationDocument["status"], Tone> = { pending: "warning", approved: "success", rejected: "danger" };
const MAX_SIZE = 5 * 1024 * 1024;

function UploadForm({ onUploaded }: { onUploaded: () => void }) {
  const [type, setType] = useState<DocumentType>("identity");
  const [file, setFile] = useState<File | null>(null);
  const [clientError, setClientError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) return setClientError("Choisissez un fichier.");
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return setClientError("Format non autorisé : PDF, JPG ou PNG uniquement.");
    if (file.size > MAX_SIZE) return setClientError("Fichier trop volumineux (5 Mo maximum).");
    setClientError(undefined);
    setPending(true);
    setError(undefined);
    try {
      await api.teacher.uploadDocument(type, file);
      setFile(null);
      if (input.current) input.current.value = "";
      onUploaded();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  const fileError = clientError ?? error?.field("file");

  return (
    <Card>
      <h2 className="text-lg font-semibold">Déposer un justificatif</h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <Select wrapperClassName="max-w-sm" label="Type de document" name="document_type" value={type} onChange={(e) => setType(e.target.value as DocumentType)} error={error?.field("document_type")}>
          {TYPES.map((d) => (
            <option key={d} value={d}>
              {t.documentType[d]}
            </option>
          ))}
        </Select>
        <div>
          <label htmlFor="doc-file" className="mb-1.5 block text-sm font-medium">
            Fichier <span className="text-danger-text" aria-hidden="true">*</span>
          </label>
          <input
            ref={input}
            id="doc-file"
            name="file"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            aria-describedby="doc-file-hint doc-file-error"
            aria-invalid={fileError ? true : undefined}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setClientError(undefined);
            }}
            className="block w-full rounded-lg border border-line-strong bg-surface text-sm file:mr-3 file:h-11 file:cursor-pointer file:border-0 file:border-r file:border-line-strong file:bg-surface-2 file:px-4 file:font-semibold file:text-ink"
          />
          <p id="doc-file-hint" className="mt-1.5 text-[13px] text-muted">
            PDF, JPG ou PNG — 5 Mo maximum. Une photo nette prise au téléphone suffit.
          </p>
          <p id="doc-file-error" aria-live="polite" className="mt-1 text-[13px] text-danger-text">
            {fileError}
          </p>
        </div>
        <FormError error={error} shownFields={["file", "document_type"]} />
        <Button type="submit" loading={pending}>
          <Icon name="upload" />
          Envoyer le document
        </Button>
      </form>
    </Card>
  );
}

export default function VerificationPage() {
  const toast = useToast();
  const profile = useApi(() => api.teacher.profile(), []);
  const docs = useApi(() => api.teacher.documents(), []);
  const submit = useAction(async () => {
    profile.setData(await api.teacher.submitVerification());
    toast.success("Dossier soumis. Notre équipe l'examine sous 48 h ouvrées.");
  });

  if (profile.loading || docs.loading) return <PageLoader />;
  const failure = profile.error ?? docs.error;
  if (failure) return <ErrorState error={failure} onRetry={() => { profile.reload(); docs.reload(); }} />;
  if (!profile.data || !docs.data) return null;

  const status = profile.data.verification_status;
  const valid = docs.data.filter((d) => d.status !== "rejected");
  const has = (type: DocumentType) => valid.some((d) => d.document_type === type);
  const ready = REQUIRED.every(has);
  const canSubmit = status === "unverified" || status === "rejected";
  const rejectionNote = docs.data.find((d) => d.status === "rejected" && d.review_note)?.review_note;

  return (
    <>
      <PageHeader
        title="Vérification du profil"
        description="Vos justificatifs sont examinés par l'équipe EduLink et ne sont jamais visibles des parents."
        action={<VerificationBadge status={status} />}
      />

      <div className="space-y-6">
        {status === "verified" && (
          <Alert tone="success" title="Votre profil est vérifié">
            Le badge « Vérifié » est affiché sur votre profil et vous apparaissez en tête des résultats.
          </Alert>
        )}
        {status === "pending" && (
          <Alert tone="info" title="Dossier en cours d'examen">
            Vous serez prévenu par notification dès qu&apos;une décision sera prise.
          </Alert>
        )}
        {status === "rejected" && (
          <Alert tone="danger" title="Dossier refusé">
            {rejectionNote ? `Motif : ${rejectionNote}` : "Votre dossier n'a pas pu être validé."} Déposez de nouveaux
            justificatifs puis soumettez à nouveau votre dossier.
          </Alert>
        )}

        {canSubmit && (
          <Card>
            <h2 className="text-lg font-semibold">Pièces obligatoires</h2>
            <ul className="mt-3 space-y-2">
              {REQUIRED.map((type) => (
                <li key={type} className="flex items-center gap-2.5">
                  <span className={has(type) ? "text-accent-text" : "text-muted"}>
                    <Icon name={has(type) ? "check" : "file"} />
                  </span>
                  <span className={has(type) ? "font-medium" : ""}>{t.documentType[type]}</span>
                  <span className="text-sm text-muted">{has(type) ? "— déposé" : "— à déposer"}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <FormError error={submit.error} />
            </div>
            <Button className="mt-2" onClick={() => submit.run()} loading={submit.pending} disabled={!ready}>
              Soumettre le dossier
            </Button>
            {!ready && <p className="mt-2 text-[13px] text-muted">Déposez une pièce d&apos;identité et au moins un diplôme pour soumettre.</p>}
          </Card>
        )}

        <section aria-labelledby="docs-title">
          <h2 id="docs-title" className="mb-3 text-lg font-semibold">
            Documents déposés
          </h2>
          {docs.data.length === 0 ? (
            <p className="text-muted">Aucun document pour le moment.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {docs.data.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4 sm:p-5">
                  <div className="min-w-0">
                    <p className="font-semibold">{t.documentType[doc.document_type]}</p>
                    <p className="text-sm text-muted">Déposé le {formatDate(doc.created_at)}</p>
                    <DocumentLink downloadUrl={doc.download_url} filename={doc.filename} />
                    {doc.review_note && <p className="mt-1 text-sm">Note de l&apos;équipe : {doc.review_note}</p>}
                  </div>
                  <Badge tone={DOC_TONE[doc.status]}>{t.documentStatus[doc.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        {status !== "verified" && status !== "pending" && <UploadForm onUploaded={() => { toast.success("Document envoyé."); docs.reload(); }} />}
      </div>
    </>
  );
}
