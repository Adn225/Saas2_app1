"use client";

import { useAuth } from "@/lib/auth";
import { SpaceShell, type NavItem } from "@/components/layout/SpaceShell";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isSuperAdmin = user?.roles.includes("super_admin") ?? false;

  const nav: NavItem[] = [
    { href: "/admin", label: "Indicateurs", icon: "chart", primary: true },
    { href: "/admin/verifications", label: "Vérifications", short: "Dossiers", icon: "shield", primary: true },
    { href: "/admin/utilisateurs", label: "Utilisateurs", short: "Comptes", icon: "users", primary: true },
    { href: "/admin/retraits", label: "Retraits", icon: "wallet", primary: true },
    { href: "/admin/journal", label: "Journal d'audit", short: "Journal", icon: "list", primary: true, hidden: !isSuperAdmin },
  ];

  return (
    <SpaceShell space="admin" nav={nav}>
      {children}
    </SpaceShell>
  );
}
