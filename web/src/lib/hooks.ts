"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { api, ApiError, toApiError } from "./api";
import type { Commune, Level, Subject } from "./types";

interface ApiState<T> {
  depsKey: string;
  tick: number;
  data?: T;
  error?: ApiError;
}

export interface ApiResult<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
  /** Relance la requête en conservant les données affichées. */
  reload: () => void;
  /** Remplace les données localement après une mutation. */
  setData: (data: T) => void;
}

/**
 * Charge une ressource et expose les états chargement / erreur / données.
 * `deps` doit contenir des valeurs sérialisables (identifiants, filtres, page).
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = [], enabled = true): ApiResult<T> {
  const depsKey = JSON.stringify(deps);
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<ApiState<T>>({ depsKey: "", tick: -1 });
  const run = useEffectEvent(fetcher);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    run().then(
      (data) => {
        if (!cancelled) setState({ depsKey, tick, data });
      },
      (error: unknown) => {
        if (!cancelled) setState({ depsKey, tick, error: toApiError(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [depsKey, tick, enabled]);

  const current = state.depsKey === depsKey;
  const settled = current && state.tick === tick;
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const setData = useCallback(
    (data: T) => setState((prev) => ({ depsKey: prev.depsKey, tick: prev.tick, data })),
    [],
  );

  return {
    data: current ? state.data : undefined,
    error: settled ? state.error : undefined,
    loading: enabled && (!current || (!settled && state.data === undefined)),
    reload,
    setData,
  };
}

// Référentiels (matières, niveaux, communes) : petits, stables, mis en cache pour la session.
interface Reference {
  subjects: Subject[];
  levels: Level[];
  communes: Commune[];
}

let referenceCache: Promise<Reference> | null = null;

function loadReference(): Promise<Reference> {
  if (!referenceCache) {
    referenceCache = Promise.all([api.reference.subjects(), api.reference.levels(), api.reference.communes()])
      .then(([subjects, levels, communes]) => ({ subjects, levels, communes }))
      .catch((error: unknown) => {
        referenceCache = null;
        throw error;
      });
  }
  return referenceCache;
}

export function useReference() {
  const result = useApi(loadReference, []);
  return {
    ...result,
    subjects: result.data?.subjects ?? [],
    levels: result.data?.levels ?? [],
    communes: result.data?.communes ?? [],
  };
}

/** État de soumission d'une action : désactive le bouton, capture l'erreur API. */
export function useAction<Args extends unknown[], R>(action: (...args: Args) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | undefined>();

  const run = useCallback(
    async (...args: Args): Promise<R | undefined> => {
      setPending(true);
      setError(undefined);
      try {
        return await action(...args);
      } catch (e) {
        setError(toApiError(e));
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [action],
  );

  return { run, pending, error, clearError: () => setError(undefined) };
}

/**
 * Appelle `callback` à intervalle régulier, uniquement quand l'onglet est visible : l'interrogation
 * est suspendue en arrière-plan (coût de données), puis relancée immédiatement au retour.
 */
export function usePolling(callback: () => void, intervalMs: number, enabled = true) {
  const tick = useEffectEvent(callback);

  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      timer = window.setInterval(() => tick(), intervalMs);
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        tick();
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs, enabled]);
}
