"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, AUTH_EVENT, getTokens, setTokens } from "./api";
import type { OtpVerifyResponse, Role, SpaceRole, User } from "./types";

interface AuthContextValue {
  user: User | null;
  /** true tant que la session initiale n'est pas résolue. */
  loading: boolean;
  spaces: SpaceRole[];
  signIn: (response: OtpVerifyResponse) => void;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const SPACE_PATH: Record<SpaceRole, string> = {
  parent: "/parent",
  teacher: "/enseignant",
  admin: "/admin",
};

export function spacesOf(roles: Role[]): SpaceRole[] {
  const spaces: SpaceRole[] = [];
  if (roles.includes("parent")) spaces.push("parent");
  if (roles.includes("teacher")) spaces.push("teacher");
  if (roles.includes("ops_admin") || roles.includes("super_admin")) spaces.push("admin");
  return spaces;
}

/** Page d'accueil après connexion : sélection du rôle si aucun, sinon premier espace disponible. */
export function homePathFor(user: User): string {
  const spaces = spacesOf(user.roles);
  return spaces.length ? SPACE_PATH[spaces[0]] : "/bienvenue";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ user: User | null; loading: boolean }>({ user: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    const resolve = (user: User | null) => {
      if (!cancelled) setState({ user, loading: false });
    };
    const initial = getTokens() ? api.auth.me() : Promise.resolve(null);
    initial.then(resolve, () => resolve(null));

    // Déconnexion signalée par la couche API (rafraîchissement refusé) ou par un autre onglet.
    const onAuthEvent = () => {
      if (!getTokens()) setState({ user: null, loading: false });
    };
    window.addEventListener(AUTH_EVENT, onAuthEvent);
    window.addEventListener("storage", onAuthEvent);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_EVENT, onAuthEvent);
      window.removeEventListener("storage", onAuthEvent);
    };
  }, []);

  const signIn = useCallback((response: OtpVerifyResponse) => {
    setTokens({ access: response.access, refresh: response.refresh });
    setState({ user: response.user, loading: false });
  }, []);

  const signOut = useCallback(async () => {
    const tokens = getTokens();
    if (tokens) {
      try {
        await api.auth.logout(tokens.refresh);
      } catch {
        // La déconnexion locale reste effective même si le serveur est injoignable.
      }
    }
    setTokens(null);
    setState({ user: null, loading: false });
  }, []);

  const setUser = useCallback((user: User) => setState({ user, loading: false }), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: state.user,
      loading: state.loading,
      spaces: state.user ? spacesOf(state.user.roles) : [],
      signIn,
      signOut,
      setUser,
    }),
    [state, signIn, signOut, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth doit être utilisé dans <AuthProvider>.");
  return context;
}
