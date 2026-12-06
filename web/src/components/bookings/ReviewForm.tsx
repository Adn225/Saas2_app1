"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import type { Booking, ReviewInput } from "@/lib/types";
import { FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { ScoreInput } from "@/components/ui/Rating";

const CRITERIA: { key: keyof Omit<ReviewInput, "comment">; label: string }[] = [
  { key: "punctuality", label: "Ponctualité" },
  { key: "pedagogy", label: "Pédagogie" },
  { key: "communication", label: "Communication" },
  { key: "professionalism", label: "Professionnalisme" },
];

export function ReviewForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const [scores, setScores] = useState({ punctuality: 0, pedagogy: 0, communication: 0, professionalism: 0 });
  const [comment, setComment] = useState("");
  const [clientError, setClientError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (CRITERIA.some((c) => scores[c.key] === 0)) {
      setClientError("Attribuez une note de 1 à 5 à chacun des quatre critères.");
      return;
    }
    setClientError(undefined);
    setPending(true);
    setError(undefined);
    try {
      await api.bookings.review(booking.id, { ...scores, comment: comment.trim() });
      onDone();
    } catch (e) {
      setError(toApiError(e));
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-xl border border-line bg-surface p-4 sm:p-5" aria-labelledby="review-title">
      <h3 id="review-title" className="text-lg font-semibold">
        Évaluer {booking.teacher_name}
      </h3>
      <p className="mt-1 text-sm text-muted">Votre avis aide les autres familles. Seuls la note globale et le commentaire sont publics.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {CRITERIA.map((c) => (
          <ScoreInput key={c.key} name={c.key} label={c.label} value={scores[c.key]} onChange={(value) => setScores((s) => ({ ...s, [c.key]: value }))} />
        ))}
      </div>
      <Textarea wrapperClassName="mt-4" label="Commentaire (facultatif)" name="comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} error={error?.field("comment")} />
      <p aria-live="polite" className="mt-2 text-[13px] text-danger-text">
        {clientError}
      </p>
      <FormError error={error} shownFields={["comment"]} />
      <Button type="submit" className="mt-3" loading={pending}>
        Publier mon avis
      </Button>
    </form>
  );
}
