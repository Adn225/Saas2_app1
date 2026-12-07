"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { useAction } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { SpaceRole } from "@/lib/types";
import { FormError } from "@/components/ui/Alert";
import { Button, LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon, type IconName } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { PageLoader } from "@/components/ui/Spinner";

export interface NavItem {
  href: string;
  label: string;
  /** Libellé court pour la barre d'onglets mobile. */
  short?: string;
  icon: IconName;
  /** Présent dans la barre d'onglets mobile (4 au maximum) ; les autres vont dans « Plus ». */
  primary?: boolean;
  /** Compteur affiché sur l'entrée (ex. messages non lus). */
  badge?: number;
  /** Réservé à certains rôles (ex. journal d'audit). */
  hidden?: boolean;
}

function NavBadge({ count, floating }: { count?: number; floating?: boolean }) {
  if (!count) return null;
  return (
    <span
      data-testid="nav-badge"
      className={cn(
        "flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold leading-none text-white",
        floating ? "absolute -right-2.5 -top-1" : "ml-auto",
      )}
    >
      {count > 9 ? "9+" : count}
      <span className="sr-only"> non lu{count > 1 ? "s" : ""}</span>
    </span>
  );
}

function isActive(pathname: string, href: string, root: string) {
  return href === root ? pathname === root : pathname === href || pathname.startsWith(`${href}/`);
}

/** Garde d'accès : connexion requise, puis rôle requis. */
function useSpaceAccess(space: SpaceRole) {
  const { user, loading, spaces } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = spaces.includes(space);
  const noRole = !!user && spaces.length === 0;

  useEffect(() => {
    if (loading) return;
    const next = encodeURIComponent(pathname + window.location.search);
    if (!user) router.replace(`/connexion?next=${next}`);
    else if (noRole) router.replace(`/bienvenue?next=${next}`);
  }, [loading, user, noRole, pathname, router]);

  return { ready: !loading && !!user && !noRole, allowed };
}

function ActivateSpace({ space }: { space: "parent" | "teacher" }) {
  const { setUser } = useAuth();
  const activate = useAction(async () => setUser(await api.auth.addRole(space)));
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <EmptyState
        icon={space === "parent" ? "users" : "graduation"}
        title={space === "parent" ? "Activez votre espace parent" : "Activez votre espace enseignant"}
        action={
          <Button onClick={() => activate.run()} loading={activate.pending}>
            Activer cet espace
          </Button>
        }
      >
        {space === "parent"
          ? "Votre compte n'a pas encore d'espace parent. Activez-le pour ajouter vos enfants et réserver des cours."
          : "Votre compte n'a pas encore d'espace enseignant. Activez-le pour créer votre profil et recevoir des demandes."}
      </EmptyState>
      <div className="mt-4">
        <FormError error={activate.error} />
      </div>
    </div>
  );
}

interface SpaceShellProps {
  space: SpaceRole;
  nav: NavItem[];
  children: ReactNode;
}

export function SpaceShell({ space, nav, children }: SpaceShellProps) {
  const { ready, allowed } = useSpaceAccess(space);
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  if (!ready) return <PageLoader />;
  if (!allowed) {
    if (space !== "admin") return <ActivateSpace space={space} />;
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <EmptyState icon="lock" title="Accès réservé" action={<LinkButton href="/">Retour à l&apos;accueil</LinkButton>}>
          Cette section est réservée à l&apos;équipe EduLink.
        </EmptyState>
      </div>
    );
  }

  const root = nav[0].href;
  const items = nav.filter((item) => !item.hidden);
  const primary = items.filter((item) => item.primary);
  const secondary = items.filter((item) => !item.primary);
  const moreActive = secondary.some((item) => isActive(pathname, item.href, root));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 gap-8 px-4 sm:px-6">
      {/* Navigation latérale (≥ md) */}
      <aside className="hidden w-52 shrink-0 md:block">
        <nav aria-label={t.spaces[space]} className="sticky top-24 py-8">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted">{t.spaces[space]}</p>
          <ul className="space-y-0.5">
            {items.map((item) => {
              const active = isActive(pathname, item.href, root);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                      active ? "bg-primary-soft text-primary-text" : "text-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <Icon name={item.icon} />
                    {item.label}
                    <NavBadge count={item.badge} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <main id="contenu" className="min-w-0 flex-1 pb-28 pt-6 md:pb-16 md:pt-8">
        {children}
      </main>

      {/* Barre d'onglets (mobile) */}
      <nav
        aria-label={t.spaces[space]}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="mx-auto flex max-w-md">
          {primary.map((item) => {
            const active = isActive(pathname, item.href, root);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                    active ? "text-primary-text" : "text-muted",
                  )}
                >
                  <span className="relative">
                    <Icon name={item.icon} size={21} />
                    <NavBadge count={item.badge} floating />
                  </span>
                  {item.short ?? item.label}
                </Link>
              </li>
            );
          })}
          {secondary.length > 0 && (
            <li className="flex-1">
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-haspopup="dialog"
                className={cn(
                  "flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
                  moreActive ? "text-primary-text" : "text-muted",
                )}
              >
                <span className="relative">
                  <Icon name="more" size={21} />
                  <NavBadge count={secondary.reduce((sum, item) => sum + (item.badge ?? 0), 0)} floating />
                </span>
                Plus
              </button>
            </li>
          )}
        </ul>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={t.spaces[space]}>
        <ul className="-mx-2">
          {secondary.map((item) => {
            const active = isActive(pathname, item.href, root);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-3 font-medium",
                    active ? "bg-primary-soft text-primary-text" : "hover:bg-surface-2",
                  )}
                >
                  <Icon name={item.icon} size={20} />
                  {item.label}
                  <NavBadge count={item.badge} />
                </Link>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
