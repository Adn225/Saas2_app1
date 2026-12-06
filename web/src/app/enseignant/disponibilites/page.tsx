"use client";

import { useState } from "react";
import { api, toApiError, type ApiError } from "@/lib/api";
import { formatClock } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Availability } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

function AddSlot({ onAdded }: { onAdded: () => void }) {
  const [weekday, setWeekday] = useState("0");
  const [start, setStart] = useState("16:00");
  const [end, setEnd] = useState("18:00");
  const [clientError, setClientError] = useState<string>();
  const [error, setError] = useState<ApiError>();
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!start || !end || end <= start) {
      setClientError("L'heure de fin doit être postérieure à l'heure de début.");
      return;
    }
    setClientError(undefined);
    setPending(true);
    setError(undefined);
    try {
      await api.teacher.createAvailability({ weekday: Number(weekday), start_time: start, end_time: end });
      onAdded();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <h2 className="text-lg font-semibold">Ajouter un créneau</h2>
      <form onSubmit={submit} noValidate className="mt-4">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1fr_130px_130px_auto] sm:items-start">
          <Select wrapperClassName="col-span-2 sm:col-span-1" label="Jour" name="weekday" value={weekday} onChange={(e) => setWeekday(e.target.value)} error={error?.field("weekday")}>
            {t.weekdays.map((day, index) => (
              <option key={day} value={index}>
                {day}
              </option>
            ))}
          </Select>
          <Input label="Début" name="start_time" type="time" value={start} onChange={(e) => setStart(e.target.value)} error={error?.field("start_time")} required />
          <Input label="Fin" name="end_time" type="time" value={end} onChange={(e) => setEnd(e.target.value)} error={clientError ?? error?.field("end_time")} required />
          <Button type="submit" loading={pending} className="col-span-2 sm:col-span-1 sm:mt-[26px]">
            <Icon name="plus" />
            Ajouter
          </Button>
        </div>
        <div className="mt-3">
          <FormError error={error} shownFields={["weekday", "start_time", "end_time"]} />
        </div>
      </form>
    </Card>
  );
}

export default function AvailabilitiesPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi(() => api.teacher.availabilities(), []);
  const remove = useAction(async (slot: Availability) => {
    await api.teacher.deleteAvailability(slot.id);
    reload();
  });

  return (
    <>
      <PageHeader title="Disponibilités" description="Vos créneaux habituels de la semaine. Ils guident les parents ; chaque demande reste soumise à votre accord." />
      <div className="space-y-6">
        {loading && <Skeleton className="h-72 w-full rounded-xl" />}
        {error && <ErrorState error={error} onRetry={reload} />}
        <FormError error={remove.error} />
        {data && (
          <dl className="divide-y divide-line rounded-xl border border-line bg-surface">
            {t.weekdays.map((day, index) => {
              const slots = data.filter((s) => s.weekday === index);
              return (
                <div key={day} className="flex gap-4 px-4 py-3 sm:px-5">
                  <dt className="w-24 shrink-0 pt-1.5 font-medium">{day}</dt>
                  <dd className="flex flex-1 flex-wrap gap-2">
                    {slots.length === 0 && <span className="pt-1.5 text-sm text-muted">Indisponible</span>}
                    {slots.map((slot) => (
                      <span key={slot.id} className="inline-flex items-center gap-1 rounded-lg bg-primary-soft py-1 pl-3 pr-1 text-sm font-medium text-primary-text">
                        {formatClock(slot.start_time)} – {formatClock(slot.end_time)}
                        <button
                          type="button"
                          disabled={remove.pending}
                          onClick={() => remove.run(slot)}
                          aria-label={`Supprimer le créneau du ${day.toLowerCase()} de ${formatClock(slot.start_time)} à ${formatClock(slot.end_time)}`}
                          className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-surface"
                        >
                          <Icon name="x" size={14} />
                        </button>
                      </span>
                    ))}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        <AddSlot onAdded={() => { toast.success("Créneau ajouté."); reload(); }} />
      </div>
    </>
  );
}
