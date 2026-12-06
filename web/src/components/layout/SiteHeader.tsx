"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SPACE_PATH, useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { t } from "@/lib/strings";
import type { SpaceRole } from "@/lib/types";
import { Avatar } from "@/components/ui/Avatar";
import { LinkButton } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/icons";
import { Logo } from "./Logo";
import { NotificationsMenu } from "./NotificationsMenu";
import { ThemeToggle } from "./ThemeToggle";
import { usePopover } from "./usePopover";

const SPACE_ICON: Record<SpaceRole, IconName> = { parent: "users", teacher: "graduation", admin: "shield" };

function currentSpace(pathname: string): SpaceRole | null {
  const entry = (Object.entries(SPACE_PATH) as [SpaceRole, string][]).find(
    ([, path]) => pathname === path || pathname.startsWith(`${path}/`),
  );
  return entry ? entry[0] : null;
}

/** Sélecteur d'espace, visible sur grand écran quand le compte cumule plusieurs rôles. */
function RoleSwitcher({ spaces, active }: { spaces: SpaceRole[]; active: SpaceRole | null }) {
  return (
    <nav aria-label="Changer d'espace" className="hidden rounded-lg border border-line bg-surface-2 p-0.5 lg:flex">
      {spaces.map((space) => (
        <Link
          key={space}
          href={SPACE_PATH[space]}
          aria-current={active === space ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium",
            active === space ? "bg-surface text-ink shadow-xs" : "text-muted hover:text-ink",
          )}
        >
          {t.spaces[space]}
        </Link>
      ))}
    </nav>
  );
}

function AccountMenu() {
  const { user, spaces, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  if (!user) return null;

  const active = currentSpace(pathname);
  const displayName = user.full_name || user.email || user.phone || "Mon compte";
  const canAddRole = !user.roles.includes("parent") || !user.roles.includes("teacher");

  const logout = async () => {
    setOpen(false);
    await signOut();
    router.push("/");
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Menu du compte : ${displayName}`}
        onClick={() => setOpen(!open)}
        className="flex h-10 items-center gap-2 rounded-lg pl-1 pr-1 hover:bg-surface-2 sm:pr-2"
      >
        <Avatar name={displayName} size={32} />
        <span className="hidden max-w-32 truncate text-sm font-medium sm:block">{displayName}</span>
        <span className="hidden text-muted sm:block">
          <Icon name="chevronDown" size={16} />
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-40 w-64 rounded-xl border border-line bg-surface py-2 shadow-lg">
          <div className="border-b border-line px-4 pb-3 pt-1">
            <p className="truncate font-semibold">{displayName}</p>
            {user.full_name && <p className="truncate text-[13px] text-muted">{user.email || user.phone}</p>}
          </div>
          <nav aria-label="Mes espaces" className="border-b border-line py-2">
            {spaces.map((space) => (
              <Link
                key={space}
                href={SPACE_PATH[space]}
                onClick={() => setOpen(false)}
                aria-current={active === space ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-2",
                  active === space && "font-semibold text-primary-text",
                )}
              >
                <Icon name={SPACE_ICON[space]} />
                {t.spaces[space]}
              </Link>
            ))}
            {canAddRole && (
              <Link
                href="/bienvenue"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-muted hover:bg-surface-2 hover:text-ink"
              >
                <Icon name="plus" />
                Ajouter un espace
              </Link>
            )}
          </nav>
          <button
            type="button"
            onClick={logout}
            className="mt-2 flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2"
          >
            <Icon name="logout" />
            {t.actions.logout}
          </button>
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const { user, loading, spaces } = useAuth();
  const pathname = usePathname();
  const onSearch = pathname.startsWith("/enseignants");

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:h-16 sm:gap-4 sm:px-6">
        <Logo />
        <nav aria-label="Navigation principale" className="ml-4 hidden md:block">
          <Link
            href="/enseignants"
            aria-current={onSearch ? "page" : undefined}
            className={cn(
              "rounded-md px-2 py-1.5 text-sm font-medium hover:text-ink",
              onSearch ? "text-primary-text" : "text-muted",
            )}
          >
            Trouver un enseignant
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {user && spaces.length > 1 && <RoleSwitcher spaces={spaces} active={currentSpace(pathname)} />}
          <Link
            href="/enseignants"
            aria-label="Trouver un enseignant"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink md:hidden"
          >
            <Icon name="search" size={20} />
          </Link>
          <ThemeToggle />
          {user && <NotificationsMenu />}
          {user && <AccountMenu />}
          {!user && !loading && pathname !== "/connexion" && (
            <LinkButton href="/connexion" size="sm" className="ml-1">
              {t.actions.login}
            </LinkButton>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} EduLink Africa — Abidjan, Côte d&apos;Ivoire</p>
        <nav aria-label="Liens de pied de page" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/enseignants" className="hover:text-ink">
            Trouver un enseignant
          </Link>
          <Link href="/connexion?next=/enseignant" className="hover:text-ink">
            Devenir enseignant
          </Link>
          <Link href="/connexion" className="hover:text-ink">
            Connexion
          </Link>
        </nav>
      </div>
    </footer>
  );
}
