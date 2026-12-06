import type { ReactNode } from "react";
import { ApiError, errorSummary } from "@/lib/api";
import { cn } from "@/lib/cn";
import { t } from "@/lib/strings";
import { Button } from "./Button";
import { Icon, type IconName } from "./icons";

type Tone = "info" | "success" | "warning" | "danger";

const TONES: Record<Tone, { box: string; icon: IconName }> = {
  info: { box: "border-line bg-primary-soft text-ink", icon: "info" },
  success: { box: "border-line bg-accent-soft text-ink", icon: "check" },
  warning: { box: "border-line bg-warning-soft text-ink", icon: "alert" },
  danger: { box: "border-line bg-danger-soft text-ink", icon: "alert" },
};

const ICON_COLOR: Record<Tone, string> = {
  info: "text-primary-text",
  success: "text-accent-text",
  warning: "text-warning-text",
  danger: "text-danger-text",
};

interface AlertProps {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Alert({ tone = "info", title, children, action, className }: AlertProps) {
  const style = TONES[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border p-3.5 text-sm", style.box, className)}
    >
      <span className={cn("mt-0.5", ICON_COLOR[tone])}>
        <Icon name={style.icon} />
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5")}>{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

/** Zone d'erreur de formulaire : toujours présente dans le DOM pour être annoncée (aria-live). */
export function FormError({ error, shownFields }: { error?: ApiError; shownFields?: string[] }) {
  return (
    <div aria-live="assertive">
      {error && <Alert tone="danger">{errorSummary(error, shownFields)}</Alert>}
    </div>
  );
}

/** Erreur de chargement d'une vue, avec bouton « Réessayer ». */
export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <Alert
      tone="danger"
      title="Chargement impossible"
      action={
        onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t.actions.retry}
          </Button>
        )
      }
    >
      {error.message}
    </Alert>
  );
}
