import { cn } from "@/lib/cn";
import type { Booking } from "@/lib/types";
import { Icon } from "@/components/ui/icons";

type StepState = "done" | "current" | "todo" | "failed";

interface Step {
  label: string;
  detail?: string;
  state: StepState;
}

function buildSteps(booking: Booking): Step[] {
  const { status } = booking;
  if (status === "declined") {
    return [
      { label: "Demande envoyée", state: "done" },
      { label: "Demande refusée par l'enseignant", detail: booking.status_reason || undefined, state: "failed" },
    ];
  }
  if (status === "cancelled") {
    return [
      { label: "Demande envoyée", state: "done" },
      { label: "Réservation annulée", detail: booking.status_reason || undefined, state: "failed" },
    ];
  }
  const order = ["pending", "accepted", "confirmed", "completed"] as const;
  const index = order.indexOf(status);
  const at = (i: number): StepState => (index > i ? "done" : index === i ? "current" : "todo");
  const done = booking.sessions.filter((s) => s.status === "completed").length;
  return [
    { label: "Demande envoyée", state: "done" },
    {
      label: index > 0 ? "Acceptée par l'enseignant" : "Réponse de l'enseignant",
      detail: index === 0 ? "En attente de sa confirmation" : undefined,
      state: index > 0 ? "done" : "current",
    },
    {
      label: index > 1 ? "Paiement confirmé" : "Paiement",
      detail: index === 1 ? "Réglez pour confirmer la réservation" : undefined,
      state: index > 1 ? "done" : at(1),
    },
    {
      label: status === "completed" ? "Séances réalisées" : "Séances",
      detail: index === 2 ? `${done} sur ${booking.sessions.length} réalisée${done > 1 ? "s" : ""}` : undefined,
      state: status === "completed" ? "done" : at(2),
    },
  ];
}

const DOT: Record<StepState, string> = {
  done: "border-accent bg-accent text-white",
  current: "border-primary-text bg-surface text-primary-text",
  todo: "border-line-strong bg-surface text-transparent",
  failed: "border-danger bg-danger text-white",
};

/** Frise verticale du statut d'une réservation. */
export function BookingTimeline({ booking }: { booking: Booking }) {
  const steps = buildSteps(booking);
  return (
    <ol aria-label="Suivi de la réservation">
      {steps.map((step, index) => (
        <li key={step.label} className="relative flex gap-3 pb-5 last:pb-0" aria-current={step.state === "current" ? "step" : undefined}>
          {index < steps.length - 1 && (
            <span aria-hidden="true" className={cn("absolute left-[11px] top-6 h-full w-px", step.state === "done" ? "bg-accent" : "bg-line-strong")} />
          )}
          <span className={cn("relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", DOT[step.state])}>
            {step.state === "done" && <Icon name="check" size={13} strokeWidth={3} />}
            {step.state === "failed" && <Icon name="x" size={13} strokeWidth={3} />}
            {step.state === "current" && <span className="h-2 w-2 rounded-full bg-primary-text" />}
          </span>
          <div className="min-w-0 pt-px">
            <p className={cn("text-sm", step.state === "todo" ? "text-muted" : "font-semibold")}>
              {step.label}
              <span className="sr-only">
                {step.state === "done" ? " — terminé" : step.state === "current" ? " — en cours" : step.state === "todo" ? " — à venir" : ""}
              </span>
            </p>
            {step.detail && <p className="text-[13px] text-muted">{step.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
