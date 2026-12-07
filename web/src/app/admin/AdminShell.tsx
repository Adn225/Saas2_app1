"use client";

import { useAuth } from "@/lib/auth";
import { SpaceShell, type NavItem } from "@/components/layout/SpaceShell";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isSuperAdmin = user?.roles.includes("super_admin") ?? false;

  const nav: NavItem[] = [
    { href: "/admin", label: "Indicateurs", icon: "chart", primary: true },
    { href: "/admin/verifications", label: "Vérifications", short: "Dossiers", icon: "shield", primary: true },
    { href: "/admin/signalements", label: "Signalements", short: "Signal.", icon: "flag", primary: true },
    { href: "/admin/utilisateurs", label: "Utilisateurs", short: "Comptes", icon: "users", primary: true },
    { href: "/admin/retraits", label: "Retraits", icon: "wallet" },
    { href: "/admin/journal", label: "Journal d'audit", icon: "list", hidden: !isSuperAdmin },
  ];

  return (
    <SpaceShell space="admin" nav={nav}>
      {children}
    </SpaceShell>
  );
}
