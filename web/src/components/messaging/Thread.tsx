"use client";

import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, errorSummary, toApiError, type ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { dayKeyOf, formatDay, formatTime } from "@/lib/format";
import { useApi, usePolling } from "@/lib/hooks";
import { useConversations } from "@/lib/messaging";
import type { ChatMessage, Conversation } from "@/lib/types";
import { ErrorState } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { PageLoader, Spinner } from "@/components/ui/Spinner";
import { ReportDialog } from "./ReportDialog";

const THREAD_POLL_MS = 8_000;
const MAX_LENGTH = 2000;
const COUNTER_FROM = 1800;

/** Fusionne sans doublon et garde l'ordre chronologique. */
function merge(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const known = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !known.has(m.id));
  if (!added.length) return current;
  return [...current, ...added].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

interface ThreadProps {
  conversationId: string;
  /** Lien « retour à la liste » (vue mobile). */
  backHref: string;
}

export function Thread({ conversationId, backHref }: ThreadProps) {
  const { conversations, reload: reloadList } = useConversations();
  const listed = conversations?.find((c) => c.id === conversationId);
  // Fil absent de la liste (ex. ouvert depuis une notification avant le premier chargement) : lecture directe.
  const direct = useApi(() => api.messaging.conversation(conversationId), [conversationId], conversations !== undefined && !listed);
  const conversation: Conversation | undefined = listed ?? direct.data;

  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [loadError, setLoadError] = useState<ApiError>();
  const [attempt, setAttempt] = useState(0);
  const [olderPage, setOlderPage] = useState<number | null>(null); // prochaine page d'anciens messages, null = début atteint
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [reporting, setReporting] = useState(false);

  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const restoreFrom = useRef<number | null>(null); // hauteur avant insertion d'anciens messages
  const polling = useRef(false);

  // Chargement initial : la page la plus récente.
  useEffect(() => {
    let cancelled = false;
    api.messaging.messages(conversationId).then(
      (page) => {
        if (cancelled) return;
        setMessages(page.results);
        setOlderPage(page.next ? 2 : null);
        setLoadError(undefined);
        api.messaging.markRead(conversationId).then(reloadList, () => undefined);
      },
      (e: unknown) => {
        if (!cancelled) setLoadError(toApiError(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [conversationId, attempt, reloadList]);

  const lastCreatedAt = messages?.length ? messages[messages.length - 1].created_at : null;

  // Nouveaux messages : toutes les 8 s, seulement ceux postérieurs au dernier connu, onglet visible uniquement.
  usePolling(
    () => {
      if (polling.current || messages === null) return;
      polling.current = true;
      const request = lastCreatedAt ? api.messaging.messagesAfter(conversationId, lastCreatedAt) : api.messaging.messages(conversationId);
      request
        .then((response) => {
          if (!response.results.length) return;
          setMessages((current) => merge(current ?? [], response.results));
          if (response.results.some((m) => !m.mine)) api.messaging.markRead(conversationId).then(reloadList, () => undefined);
        })
        .catch(() => undefined) // échec silencieux : nouvelle tentative au prochain cycle
        .finally(() => {
          polling.current = false;
        });
    },
    THREAD_POLL_MS,
    messages !== null,
  );

  // Défilement : en bas à l'ouverture et à l'arrivée d'un message si l'on y était déjà ;
  // position conservée quand on charge des messages plus anciens.
  const count = messages?.length ?? 0;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (restoreFrom.current !== null) {
      el.scrollTop += el.scrollHeight - restoreFrom.current;
      restoreFrom.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [count]);

  const onScroll = () => {
    const el = scroller.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const loadOlder = async () => {
    if (olderPage === null) return;
    setLoadingOlder(true);
    try {
      const page = await api.messaging.messages(conversationId, olderPage);
      restoreFrom.current = scroller.current?.scrollHeight ?? null;
      setMessages((current) => merge(current ?? [], page.results));
      setOlderPage(page.next ? olderPage + 1 : null);
    } catch {
      // Le bouton reste affiché : l'utilisateur peut réessayer.
    } finally {
      setLoadingOlder(false);
    }
  };

  const onSent = (message: ChatMessage) => {
    stickToBottom.current = true;
    setMessages((current) => merge(current ?? [], [message]));
    reloadList();
  };

  if (loadError) {
    return (
      <div className="flex flex-1 flex-col justify-center p-4">
        {loadError.status === 404 ? (
          <EmptyState icon="message" title="Conversation introuvable" action={<Link href={backHref} className="font-semibold text-primary-text underline underline-offset-4">Retour aux messages</Link>}>
            Ce fil n&apos;existe pas ou vous n&apos;y participez pas.
          </EmptyState>
        ) : (
          <ErrorState error={loadError} onRetry={() => setAttempt((n) => n + 1)} />
        )}
      </div>
    );
  }

  const otherName = conversation?.other_name ?? "Conversation";

  return (
    <>
      <header className="flex items-center gap-2 border-b border-line px-2 py-2.5 sm:px-4">
        <Link
          href={backHref}
          scroll={false}
          aria-label="Retour à la liste des conversations"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 md:hidden"
        >
          <span className="rotate-180">
            <Icon name="chevronRight" size={20} />
          </span>
        </Link>
        <Avatar name={otherName} size={36} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold" data-testid="thread-title">
            {otherName}
          </h2>
          {conversation?.my_role === "parent" && (
            <Link href={`/enseignants/${conversation.teacher_id}`} className="text-[13px] text-primary-text underline-offset-4 hover:underline">
              Voir le profil
            </Link>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setReporting(true)} className="text-muted">
          <Icon name="flag" size={16} />
          Signaler
        </Button>
      </header>

      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
        {messages === null ? (
          <PageLoader label="Chargement des messages…" />
        ) : (
          <>
            {olderPage !== null && (
              <div className="mb-4 flex justify-center">
                <Button variant="secondary" size="sm" onClick={loadOlder} loading={loadingOlder}>
                  Afficher les messages précédents
                </Button>
              </div>
            )}
            {messages.length === 0 && (
              <p className="py-10 text-center text-muted">
                {conversation?.my_role === "teacher"
                  ? "Aucun message pour le moment."
                  : `Écrivez votre premier message à ${otherName} : présentez votre enfant et ce que vous recherchez.`}
              </p>
            )}
            {/* role="log" : les nouveaux messages sont annoncés sans interrompre la saisie. */}
            <div role="log" aria-live="polite" aria-label={`Messages échangés avec ${otherName}`} className="space-y-1.5">
              {messages.map((message, index) => {
                const newDay = index === 0 || dayKeyOf(messages[index - 1].created_at) !== dayKeyOf(message.created_at);
                return (
                  <Fragment key={message.id}>
                    {newDay && (
                      <p className="py-3 text-center text-xs font-medium text-muted first:pt-0">
                        <span className="rounded-full bg-surface-2 px-3 py-1">{formatDay(message.created_at)}</span>
                      </p>
                    )}
                    <div className={cn("flex", message.mine ? "justify-end" : "justify-start")} data-testid="message" data-mine={message.mine}>
                      <div
                        className={cn(
                          "max-w-[85%] rounded-2xl px-3.5 py-2 sm:max-w-[70%]",
                          message.mine ? "rounded-br-md bg-primary text-on-primary" : "rounded-bl-md bg-surface-2 text-ink",
                        )}
                      >
                        <span className="sr-only">{message.mine ? "Vous : " : `${otherName} : `}</span>
                        <p className="whitespace-pre-wrap break-words">{message.body}</p>
                        <p className={cn("mt-0.5 text-right text-[11px]", message.mine ? "text-on-primary/80" : "text-muted")}>
                          <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
                        </p>
                      </div>
                    </div>
                  </Fragment>
                );
              })}
            </div>
          </>
        )}
      </div>

      <Composer conversationId={conversationId} contactsUnlocked={conversation?.contacts_unlocked ?? true} disabled={messages === null} onSent={onSent} />

      <ReportDialog conversationId={conversationId} otherName={otherName} open={reporting} onClose={() => setReporting(false)} />
    </>
  );
}

interface ComposerProps {
  conversationId: string;
  contactsUnlocked: boolean;
  disabled: boolean;
  onSent: (message: ChatMessage) => void;
}

function Composer({ conversationId, contactsUnlocked, disabled, onSent }: ComposerProps) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const send = async () => {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError(undefined);
    try {
      onSent(await api.messaging.send(conversationId, text));
      setBody("");
      window.requestAnimationFrame(resize);
    } catch (e) {
      const apiError = toApiError(e);
      // Refus du serveur (coordonnées avant réservation payée, correspondant inactif, débit) : affiché sous le champ.
      setError(apiError.field("body") ?? errorSummary(apiError));
    } finally {
      setSending(false);
      window.requestAnimationFrame(() => input.current?.focus());
    }
  };

  return (
    <form
      className="border-t border-line px-3 py-3 sm:px-5"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {!contactsUnlocked && (
        <p className="mb-2 flex items-start gap-2 text-[13px] text-muted" data-testid="contacts-hint">
          <span className="mt-0.5">
            <Icon name="lock" size={14} />
          </span>
          Les numéros de téléphone et adresses e-mail pourront être échangés une fois une réservation payée.
        </p>
      )}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="message-body" className="sr-only">
            Votre message
          </label>
          <textarea
            ref={input}
            id="message-body"
            name="body"
            rows={1}
            maxLength={MAX_LENGTH}
            value={body}
            disabled={disabled || sending}
            placeholder="Écrivez votre message…"
            aria-describedby="message-help message-error"
            aria-invalid={error ? true : undefined}
            onChange={(event) => {
              setBody(event.target.value);
              if (error) setError(undefined);
              resize();
            }}
            onKeyDown={(event) => {
              // Entrée envoie ; Maj+Entrée insère un retour à la ligne.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
            className={cn(
              "block max-h-[140px] min-h-11 w-full resize-none rounded-lg border bg-surface px-3 py-2.5 text-[15px] text-ink placeholder:text-muted/70",
              "focus:border-ring focus:outline-2 focus:outline-offset-0 focus:outline-ring/40 disabled:opacity-70",
              error ? "border-danger" : "border-line-strong",
            )}
          />
        </div>
        <Button type="submit" disabled={disabled || sending || !body.trim()} aria-label="Envoyer le message" className="w-11 shrink-0 px-0 sm:w-auto sm:px-4">
          {sending ? <Spinner size={18} /> : <Icon name="send" />}
          <span className="hidden sm:inline">Envoyer</span>
        </Button>
      </div>
      <div className="mt-1.5 flex items-start justify-between gap-3 text-[13px]">
        <p id="message-error" aria-live="polite" className="text-danger-text" data-testid="composer-error">
          {error}
        </p>
        <p id="message-help" className="shrink-0 text-muted">
          {body.length >= COUNTER_FROM ? (
            <span className={body.length >= MAX_LENGTH ? "font-semibold text-danger-text" : undefined}>
              {body.length} / {MAX_LENGTH}
            </span>
          ) : (
            <span className="hidden sm:inline">Entrée pour envoyer · Maj + Entrée pour un retour à la ligne</span>
          )}
        </p>
      </div>
    </form>
  );
}
