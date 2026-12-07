"use client";

import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { AppNotification } from "@/lib/types";
import { ErrorState } from "@/components/ui/Alert";
import { Icon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/Spinner";
import { usePopover } from "./usePopover";

/** Page à ouvrir pour une notification, selon son type et le rôle destinataire. */
function targetOf(n: AppNotification): string | null {
  const bookingId = n.data.booking_id;
  if (n.kind === "message.new") {
    const base = n.data.as_role === "teacher" ? "/enseignant/messages" : "/parent/messages";
    return n.data.conversation_id ? `${base}?c=${n.data.conversation_id}` : base;
  }
  if (n.kind === "booking.requested") return "/enseignant/demandes";
  if (n.kind === "booking.confirmed") return "/enseignant/seances";
  if (n.kind === "booking.cancelled") return null;
  if (n.kind.startsWith("booking.") || n.kind === "payment.succeeded") {
    return bookingId ? `/parent/reservations/${bookingId}` : "/parent/reservations";
  }
  if (n.kind.startsWith("session.")) return "/parent/reservations";
  if (n.kind === "teacher.verification") return "/enseignant/verification";
  if (n.kind.startsWith("payout.")) return "/enseignant/revenus";
  return null;
}

export function NotificationsMenu() {
  const { user } = useAuth();
  const router = useRouter();
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const { data, error, loading, reload, setData } = useApi(() => api.notifications.list(), [user?.id]);

  const items = data?.results ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  const openItem = async (n: AppNotification) => {
    if (!n.read_at && data) {
      setData({
        ...data,
        results: data.results.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)),
      });
      api.notifications.markRead(n.id).catch(() => reload());
    }
    const target = targetOf(n);
    if (target) {
      setOpen(false);
      router.push(target);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"}
        onClick={() => {
          if (!open) reload();
          setOpen(!open);
        }}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
      >
        <Icon name="bell" size={20} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-40 rounded-xl border border-line bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <p className="border-b border-line px-4 py-3 font-display font-semibold">Notifications</p>
          <div className="max-h-[60dvh] overflow-y-auto">
            {loading && (
              <div className="flex justify-center py-8 text-muted" role="status" aria-label="Chargement">
                <Spinner />
              </div>
            )}
            {error && (
              <div className="p-3">
                <ErrorState error={error} onRetry={reload} />
              </div>
            )}
            {!loading && !error && items.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-muted">Aucune notification pour le moment.</p>
            )}
            {items.length > 0 && (
              <ul className="divide-y divide-line">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className="flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2"
                    >
                      <span
                        className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary-text")}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm", !n.read_at && "font-semibold")}>
                          {n.title}
                          {!n.read_at && <span className="sr-only"> (non lue)</span>}
                        </span>
                        {n.body && <span className="block truncate text-[13px] text-muted">{n.body}</span>}
                        <span className="mt-0.5 block text-xs text-muted">{formatDateTime(n.created_at)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
