"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { useConversations } from "@/lib/messaging";
import type { Conversation } from "@/lib/types";
import { ErrorState } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Spinner";
import { Thread } from "./Thread";

function ConversationItem({ conversation, href, active }: { conversation: Conversation; href: string; active: boolean }) {
  const unread = conversation.unread_count;
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={active ? "page" : undefined}
        data-testid="conversation-item"
        className={cn("flex items-center gap-3 px-4 py-3", active ? "bg-primary-soft" : "hover:bg-surface-2")}
      >
        <Avatar name={conversation.other_name} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("truncate", unread ? "font-bold" : "font-semibold")}>{conversation.other_name}</span>
            {conversation.last_message_at && (
              <span className="shrink-0 text-xs text-muted">{formatDateTime(conversation.last_message_at)}</span>
            )}
          </span>
          <span className="flex items-center justify-between gap-2">
            <span className={cn("truncate text-sm", unread ? "font-medium text-ink" : "text-muted")}>
              {conversation.last_message ?? "Aucun message pour le moment"}
            </span>
            {unread > 0 && (
              <span
                data-testid="conversation-unread"
                className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary"
              >
                {unread > 9 ? "9+" : unread}
                <span className="sr-only"> message{unread > 1 ? "s" : ""} non lu{unread > 1 ? "s" : ""}</span>
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/**
 * Messagerie d'un espace (parent ou enseignant) : liste des conversations + fil.
 * Deux volets sur grand écran ; sur mobile, la liste et le fil sont deux vues, le fil étant
 * choisi par ?c=<id> dans l'URL (le bouton « Retour » du navigateur revient à la liste).
 */
export function MessagesView() {
  const pathname = usePathname();
  const selected = useSearchParams().get("c");
  const { role, conversations, loading, error, reload } = useConversations();

  return (
    <div className="-mb-12 flex h-[calc(100dvh-9rem)] min-h-[420px] overflow-hidden rounded-xl border border-line bg-surface md:mb-0 md:h-[calc(100dvh-10rem)]">
      <section
        aria-label="Conversations"
        className={cn("w-full flex-col md:flex md:w-80 md:shrink-0 md:border-r md:border-line", selected ? "hidden" : "flex")}
      >
        <header className="border-b border-line px-4 py-3.5">
          <h1 className="text-lg font-bold">Messages</h1>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading && (
            <div role="status" aria-label="Chargement des conversations" className="space-y-4 p-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-4/5" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && !conversations && (
            <div className="p-3">
              <ErrorState error={error} onRetry={reload} />
            </div>
          )}
          {conversations && conversations.length === 0 && (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-muted">
                <Icon name="message" size={22} />
              </span>
              <p className="mt-3 font-semibold">Aucune conversation</p>
              {role === "parent" ? (
                <>
                  <p className="mt-1 text-sm text-muted">
                    Posez vos questions à un enseignant avant de réserver : utilisez le bouton « Contacter » de son profil.
                  </p>
                  <LinkButton href="/enseignants" size="sm" className="mt-4">
                    Trouver un enseignant
                  </LinkButton>
                </>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  Ce sont les parents qui engagent la conversation. Leurs messages apparaîtront ici ; vous serez prévenu par
                  une notification.
                </p>
              )}
            </div>
          )}
          {conversations && conversations.length > 0 && (
            <ul className="divide-y divide-line">
              {conversations.map((conversation) => (
                <ConversationItem
                  key={conversation.id}
                  conversation={conversation}
                  href={`${pathname}?c=${conversation.id}`}
                  active={conversation.id === selected}
                />
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="Fil de discussion" className={cn("min-w-0 flex-1 flex-col md:flex", selected ? "flex" : "hidden")}>
        {selected ? (
          <Thread key={selected} conversationId={selected} backHref={pathname} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-muted">
            <Icon name="message" size={28} />
            <p className="mt-3">Sélectionnez une conversation pour afficher les messages.</p>
          </div>
        )}
      </section>
    </div>
  );
}
