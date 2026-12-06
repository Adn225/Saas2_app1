"use client";

import { cn } from "@/lib/cn";
import { formatRating } from "@/lib/format";
import { Icon } from "./icons";

/** Note moyenne compacte : « ★ 4,8 (12 avis) » ou « Nouveau ». */
export function RatingSummary({ avg, count }: { avg: string | number; count: number }) {
  if (!count) return <span className="text-sm text-muted">Pas encore d&apos;avis</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span className="text-warning-text">
        <Icon name="star" size={15} filled />
      </span>
      <span className="font-semibold">{formatRating(avg)}</span>
      <span className="text-muted">
        ({count} avis)
      </span>
    </span>
  );
}

export function Stars({ value, size = 15 }: { value: number; size?: number }) {
  const rounded = Math.round(value);
  return (
    <span className="inline-flex" role="img" aria-label={`${formatRating(value)} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= rounded ? "text-warning-text" : "text-line-strong"}>
          <Icon name="star" size={size} filled={n <= rounded} />
        </span>
      ))}
    </span>
  );
}

interface ScoreInputProps {
  label: string;
  name: string;
  value: number;
  onChange: (value: number) => void;
}

/** Saisie d'une note de 1 à 5 : groupe de boutons radio stylés, utilisable au clavier. */
export function ScoreInput({ label, name, value, onChange }: ScoreInputProps) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className={cn(
              "flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              value === n
                ? "border-primary bg-primary text-on-primary"
                : "border-line-strong bg-surface text-ink hover:bg-surface-2",
            )}
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
              aria-label={`${label} : ${n} sur 5`}
            />
            {n}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
