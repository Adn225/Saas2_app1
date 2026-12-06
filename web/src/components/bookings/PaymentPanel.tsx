"use client";

import { useRef, useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { t } from "@/lib/strings";
import type { Booking, Payment, PaymentMethod } from "@/lib/types";
import { Alert, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

const METHODS = Object.keys(t.paymentMethod) as PaymentMethod[];

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

interface PaymentPanelProps {
  booking: Booking;
  /** Appelé quand le paiement est confirmé : la réservation doit être rechargée. */
  onPaid: () => void;
}

export function PaymentPanel({ booking, onPaid }: PaymentPanelProps) {
  const [method, setMethod] = useState<PaymentMethod>("wave");
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState<"pay" | "succeeded" | "failed" | null>(null);
  // Une clé par tentative de paiement : conservée si la requête échoue côté réseau (rejeu sans doublon),
  // renouvelée dès que le serveur a répondu.
  const idempotencyKey = useRef<string | null>(null);

  const pay = async () => {
    setPending("pay");
    setError(undefined);
    idempotencyKey.current ??= newIdempotencyKey();
    try {
      const created = await api.payments.create(booking.id, method, idempotencyKey.current);
      idempotencyKey.current = null;
      if (created.checkout_url) {
        // Prestataire réel : redirection vers sa page de paiement (aucune donnée de carte chez EduLink).
        window.location.assign(created.checkout_url);
        return;
      }
      setPayment(created);
      if (created.status === "succeeded") onPaid();
    } catch (e) {
      const apiError = toApiError(e);
      if (apiError.status !== 0) idempotencyKey.current = null;
      setError(apiError);
    } finally {
      setPending(null);
    }
  };

  const simulate = async (outcome: "succeeded" | "failed") => {
    if (!payment) return;
    setPending(outcome);
    setError(undefined);
    try {
      const updated = await api.payments.sandboxComplete(payment.id, outcome);
      if (updated.status === "succeeded") onPaid();
      else setPayment(updated);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(null);
    }
  };

  if (payment && payment.is_test && payment.status === "pending") {
    return (
      <div className="rounded-xl border-2 border-dashed border-line-strong bg-warning-soft p-4 sm:p-5" data-testid="sandbox-panel">
        <p className="text-xs font-bold uppercase tracking-wider text-warning-text">Environnement de test</p>
        <h3 className="mt-1 text-lg font-semibold">Paiement de démonstration (sandbox)</h3>
        <p className="mt-1.5 text-sm">
          Aucun argent réel n&apos;est débité. Ce panneau remplace la page {t.paymentMethod[payment.method]} du prestataire
          de paiement pour simuler le règlement de <strong>{formatMoney(payment.amount)}</strong>.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button onClick={() => simulate("succeeded")} loading={pending === "succeeded"} disabled={pending !== null}>
            Simuler un paiement réussi
          </Button>
          <Button variant="secondary" onClick={() => simulate("failed")} loading={pending === "failed"} disabled={pending !== null}>
            Simuler un échec
          </Button>
        </div>
        <div className="mt-3">
          <FormError error={error} />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h3 className="text-lg font-semibold">Régler la réservation</h3>
      <p className="mt-1 text-sm text-muted">
        L&apos;enseignant a accepté votre demande. Le paiement confirme les séances et vous donne accès aux codes de
        validation.
      </p>
      {payment?.status === "failed" && (
        <Alert tone="danger" className="mt-3" title="Le paiement a échoué">
          Aucun montant n&apos;a été débité. Vous pouvez réessayer, avec le même moyen de paiement ou un autre.
        </Alert>
      )}
      <fieldset className="mt-4" disabled={pending !== null}>
        <legend className="mb-2 text-sm font-medium">Moyen de paiement</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {METHODS.map((m) => (
            <label
              key={m}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                method === m ? "border-primary-text bg-primary-soft" : "border-line-strong hover:bg-surface-2",
              )}
            >
              <input type="radio" name="payment-method" value={m} checked={method === m} onChange={() => setMethod(m)} className="h-4 w-4 accent-(--primary)" />
              {t.paymentMethod[m]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4">
        <FormError error={error?.status === 503 ? undefined : error} />
        {error?.status === 503 && (
          <Alert tone="warning" title="Paiement en ligne indisponible">
            {error.message}
          </Alert>
        )}
      </div>
      <Button className="mt-4" size="lg" block onClick={pay} loading={pending === "pay"}>
        Payer {formatMoney(booking.total_amount)}
      </Button>
    </div>
  );
}
