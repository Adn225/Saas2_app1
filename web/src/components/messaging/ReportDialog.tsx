"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { t } from "@/lib/strings";
import type { SafetyReason } from "@/lib/types";
import { Alert, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

const REASONS = Object.keys(t.safetyReason) as SafetyReason[];

interface ReportDialogProps {
  conversationId: string;
  otherName: string;
  open: boolean;
  onClose: () => void;
}

export function ReportDialog({ conversationId, otherName, open, onClose }: ReportDialogProps) {
  const toast = useToast();
  const [reason, setReason] = useState<SafetyReason | "">("");
  const [details, setDetails] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) return setReasonError("Choisissez le motif du signalement.");
    setReasonError(undefined);
    setPending(true);
    setError(undefined);
    try {
      const response = await api.messaging.report(conversationId, { reason, details: details.trim() });
      toast.success(response.detail || "Signalement transmis à notre équipe.");
      setReason("");
      setDetails("");
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Signaler cette conversation">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Alert tone="info" title="Votre signalement est confidentiel">
          {otherName} n&apos;en sera pas informé. Notre équipe examinera la conversation et vous recontactera si nécessaire.
        </Alert>
        <Select
          label="Motif"
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value as SafetyReason | "")}
          error={reasonError ?? error?.field("reason")}
          required
        >
          <option value="">Choisir…</option>
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {t.safetyReason[r]}
            </option>
          ))}
        </Select>
        <Textarea
          label="Précisions (facultatif)"
          name="details"
          rows={4}
          maxLength={2000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          error={error?.field("details")}
          placeholder="Décrivez ce qui vous a alerté."
        />
        <FormError error={error} shownFields={["reason", "details"]} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t.actions.cancel}
          </Button>
          <Button type="submit" loading={pending}>
            Envoyer le signalement
          </Button>
        </div>
      </form>
    </Modal>
  );
}
