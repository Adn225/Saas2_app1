"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { formatDateCompact, formatMoney } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Earnings, Payout, PayoutOperator } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, PageHeader, Section } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton, SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const OPERATORS: PayoutOperator[] = ["wave", "orange_money", "mtn_momo", "moov_money"];
const MIN_PAYOUT = 1000;
const PAYOUT_TONE: Record<Payout["status"], Tone> = { requested: "warning", paid: "success", rejected: "danger" };

function PayoutForm({ earnings, onDone }: { earnings: Earnings; onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [operator, setOperator] = useState<PayoutOperator>("wave");
  const [phone, setPhone] = useState("+225");
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const disabled = earnings.available < MIN_PAYOUT;
  const fieldError = (name: string) => clientErrors[name] ?? error?.field(name);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    const value = Number(amount);
    const cleanPhone = phone.replace(/[\s\-.()]/g, "");
    if (!Number.isInteger(value) || value < MIN_PAYOUT) problems.amount = `Le retrait minimum est de ${formatMoney(MIN_PAYOUT)}.`;
    else if (value > earnings.available) problems.amount = "Montant supérieur à votre solde disponible.";
    if (!/^\+[1-9]\d{7,14}$/.test(cleanPhone)) problems.phone = "Numéro au format international attendu (ex. +2250700000000).";
    setClientErrors(problems);
    if (Object.keys(problems).length) return;
    setPending(true);
    setError(undefined);
    try {
      await api.teacher.requestPayout({ amount: value, operator, phone: cleanPhone });
      setAmount("");
      onDone();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <h2 className="text-lg font-semibold">Demander un retrait Mobile Money</h2>
      <p className="mt-1 text-sm text-muted">
        {disabled
          ? `Le retrait est possible à partir de ${formatMoney(MIN_PAYOUT)} de solde disponible.`
          : `Jusqu'à ${formatMoney(earnings.available)}. Le versement est effectué par notre équipe sous 2 jours ouvrés.`}
      </p>
      <form onSubmit={submit} noValidate className="mt-4">
        <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-3">
          <Input label="Montant (FCFA)" name="amount" type="number" inputMode="numeric" min={MIN_PAYOUT} max={earnings.available} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} error={fieldError("amount")} required />
          <Select label="Opérateur" name="operator" value={operator} onChange={(e) => setOperator(e.target.value as PayoutOperator)} error={fieldError("operator")}>
            {OPERATORS.map((op) => (
              <option key={op} value={op}>
                {t.paymentMethod[op]}
              </option>
            ))}
          </Select>
          <Input label="Numéro du compte" name="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={fieldError("phone")} required />
        </fieldset>
        <div className="mt-3">
          <FormError error={error} shownFields={["amount", "operator", "phone"]} />
        </div>
        <Button type="submit" className="mt-2" loading={pending} disabled={disabled}>
          Demander le retrait
        </Button>
      </form>
    </Card>
  );
}

export default function EarningsPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const earnings = useApi(() => api.teacher.earnings(), []);
  const payouts = useApi(() => api.teacher.payouts(page), [page]);
  const e = earnings.data;

  return (
    <>
      <PageHeader title="Revenus et retraits" description="Vos gains sont calculés sur les séances réalisées et payées, commission EduLink déduite." />
      <div className="space-y-8">
        {earnings.loading && <Skeleton className="h-40 w-full rounded-xl" />}
        {earnings.error && <ErrorState error={earnings.error} onRetry={earnings.reload} />}
        {e && (
          <>
            <section aria-label="Synthèse des revenus" className="rounded-xl border border-line bg-surface">
              <div className="border-b border-line p-4 sm:p-6">
                <p className="text-sm text-muted">Solde disponible</p>
                <p className="mt-1 font-display text-3xl font-bold" data-testid="available-balance">
                  {formatMoney(e.available)}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-4 text-sm sm:grid-cols-5 sm:p-6">
                <div>
                  <dt className="text-muted">Séances réalisées</dt>
                  <dd className="mt-0.5 text-base font-semibold">{e.completed_sessions}</dd>
                </div>
                <div>
                  <dt className="text-muted">Montant brut</dt>
                  <dd className="mt-0.5 text-base font-semibold">{formatMoney(e.gross)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Commission</dt>
                  <dd className="mt-0.5 text-base font-semibold">− {formatMoney(e.commission)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Gains nets</dt>
                  <dd className="mt-0.5 text-base font-semibold">{formatMoney(e.net)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Déjà versé</dt>
                  <dd className="mt-0.5 text-base font-semibold">{formatMoney(e.paid_out)}</dd>
                </div>
              </dl>
            </section>
            <PayoutForm
              earnings={e}
              onDone={() => {
                toast.success("Demande de retrait enregistrée.");
                earnings.reload();
                payouts.reload();
              }}
            />
          </>
        )}

        <Section title="Historique des retraits">
          {payouts.loading && <SkeletonList rows={2} />}
          {payouts.error && <ErrorState error={payouts.error} onRetry={payouts.reload} />}
          {payouts.data && payouts.data.results.length === 0 && (
            <EmptyState icon="wallet" title="Aucun retrait demandé">
              Vos demandes de versement et leur statut s&apos;afficheront ici.
            </EmptyState>
          )}
          {payouts.data && payouts.data.results.length > 0 && (
            <>
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {payouts.data.results.map((payout) => (
                  <li key={payout.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4 sm:p-5">
                    <div>
                      <p className="font-semibold">{formatMoney(payout.amount)}</p>
                      <p className="text-sm text-muted">
                        {t.paymentMethod[payout.operator]} · {payout.phone} · {formatDateCompact(payout.created_at)}
                      </p>
                      {payout.note && <p className="mt-1 text-sm">Note : {payout.note}</p>}
                    </div>
                    <Badge tone={PAYOUT_TONE[payout.status]}>{t.payoutStatus[payout.status]}</Badge>
                  </li>
                ))}
              </ul>
              <Pagination page={page} count={payouts.data.count} pageSize={20} onChange={setPage} />
            </>
          )}
        </Section>
      </div>
    </>
  );
}
