"use client";

import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { api, type ApiError } from "./api";
import { useAuth } from "./auth";
import { useApi, usePolling } from "./hooks";
import type { Conversation } from "./types";

const LIST_POLL_MS = 30_000;

interface ConversationsValue {
  role: "parent" | "teacher";
  conversations: Conversation[] | undefined;
  loading: boolean;
  error: ApiError | undefined;
  /** Total des messages non lus (pastille de navigation). */
  unread: number;
  reload: () => void;
}

const ConversationsContext = createContext<ConversationsValue | null>(null);

/**
 * Liste des conversations d'un espace, partagée entre la navigation (pastille « non lus ») et la
 * page Messages : une seule interrogation toutes les 30 s, suspendue quand l'onglet est masqué.
 */
export function ConversationsProvider({ role, children }: { role: "parent" | "teacher"; children: ReactNode }) {
  const { user } = useAuth();
  const enabled = !!user && user.roles.includes(role);
  const { data, error, loading, reload } = useApi(() => api.messaging.conversations(role), [role, user?.id], enabled);
  usePolling(reload, LIST_POLL_MS, enabled);

  const value = useMemo<ConversationsValue>(
    () => ({
      role,
      conversations: data?.results,
      loading,
      error,
      unread: (data?.results ?? []).reduce((sum, c) => sum + c.unread_count, 0),
      reload,
    }),
    [role, data, loading, error, reload],
  );

  return <ConversationsContext.Provider value={value}>{children}</ConversationsContext.Provider>;
}

export function useConversations(): ConversationsValue {
  const context = useContext(ConversationsContext);
  if (!context) throw new Error("useConversations doit être utilisé dans <ConversationsProvider>.");
  return context;
}
