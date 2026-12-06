"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateCompact, formatMoney } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { AdminPayout } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

export default function AdminPayoutsPage() {
  const toast = useToast();
  const [status, setStatus] = useState("requested");
  const [page, setPage] = useState(1);
  const [decision, setDecision] = useState<{ payout: AdminPayout; kind: "paid" | "rejected" } | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();
  const { data, error, loading, reload } = useApi(() => api.admin.payouts(status, page), [status, page]);

  const decide = useAction(async () => {
    if (!decision) return;
    await api.admin.decidePayout(decision.payout.id, decision.kind, note.trim());
    setDecision(null);
    toast.success(decision.kind === "paid" ? "Retrait marqué comme versé." : "Retrait refusé.");
    reload();
  });

  const open = (payout: AdminPayout, kind: "paid" | "rejected") => {
    decide.clearError();
    setNote("");
    setNoteError(undefined);
    setDecision({ payout, kind });
  };

  const submit = () => {
    if (decision?.kind === "rejected" && !note.trim()) return setNoteError("Indiquez le motif du refus.");
    setNoteError(undefined);
    decide.run();
  };

  return (
    <>
      <PageHeader title="Retraits des enseignants" description="Effectuez le versement Mobile Money chez l'opérateur, puis enregistrez ici le résultat." />
      <Select label="File" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} wrapperClassName="mb-4 max-w-xs">
        <option value="requested">À verser</option>
        <option value="paid">Versés</option>
        <option value="rejected">Refusés</option>
        <option value="">Tous</option>
      </Select>

      {loading && <SkeletonList />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="wallet" title={status === "requested" ? "Aucun retrait à traiter" : "Aucun retrait dans cette file"}>
          Les demandes des enseignants apparaissent ici dès leur création.
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((payout) => (
              <li key={payout.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5" data-testid="payout-row">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-lg font-bold">{formatMoney(payout.amount)}</p>
                    <Badge tone={payout.status === "paid" ? "success" : payout.status === "rejected" ? "danger" : "warning"}>{t.payoutStatus[payout.status]}</Badge>
                  </div>
                  <p className="text-sm">
                    {payout.teacher_name || "Enseignant"} · {t.paymentMethod[payout.operator]} · <span className="font-mono">{payout.phone}</span>
                  </p>
                  <p className="text-[13px] text-muted">
                    Demandé le {formatDateCompact(payout.created_at)}
                    {payout.processed_at && ` · traité le ${formatDateCompact(payout.processed_at)}`}
                  </p>
                  {payout.note && <p className="mt-1 text-sm">Note : {payout.note}</p>}
                </div>
                {payout.status === "requested" && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => open(payout, "paid")}>
                      Marquer versé
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => open(payout, "rejected")}>
                      Refuser
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
          </div>
        </>
      )}

      <Modal
        open={decision !== null}
        onClose={() => setDecision(null)}
        title={decision?.kind === "paid" ? "Confirmer le versement" : "Refuser ce retrait"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)}>
              {t.actions.cancel}
            </Button>
            <Button variant={decision?.kind === "paid" ? "primary" : "danger"} loading={decide.pending} onClick={submit}>
              {decision?.kind === "paid" ? "Confirmer le versement" : "Refuser le retrait"}
            </Button>
          </>
        }
      >
        {decision && (
          <p className="text-sm">
            {decision.kind === "paid" ? "Confirmez que " : "Refus du retrait de "}
            <strong>{formatMoney(decision.payout.amount)}</strong>
            {decision.kind === "paid" ? " ont bien été envoyés à " : " demandé par "}
            {decision.payout.teacher_name || "l'enseignant"} ({t.paymentMethod[decision.payout.operator]}, {decision.payout.phone}).
          </p>
        )}
        <Textarea
          wrapperClassName="mt-4"
          label={decision?.kind === "paid" ? "Référence de la transaction (facultatif)" : "Motif du refus"}
          name="note"
          rows={3}
          maxLength={1000}
          required={decision?.kind === "rejected"}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={noteError}
        />
        <div className="mt-3">
          <FormError error={decide.error} />
        </div>
      </Modal>
    </>
  );
}
