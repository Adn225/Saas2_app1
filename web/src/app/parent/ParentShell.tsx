"use client";

import { useConversations } from "@/lib/messaging";
import { SpaceShell, type NavItem } from "@/components/layout/SpaceShell";

export function ParentShell({ children }: { children: React.ReactNode }) {
  const { unread } = useConversations();

  // Barre d'onglets mobile : 4 entrées + « Plus » (5 emplacements au maximum).
  const nav: NavItem[] = [
    { href: "/parent", label: "Tableau de bord", short: "Accueil", icon: "home", primary: true },
    { href: "/parent/reservations", label: "Réservations", short: "Cours", icon: "calendar", primary: true },
    { href: "/parent/messages", label: "Messages", icon: "message", primary: true, badge: unread },
    { href: "/parent/enfants", label: "Mes enfants", short: "Enfants", icon: "users", primary: true },
    { href: "/parent/paiements", label: "Paiements et reçus", icon: "card" },
    { href: "/parent/profil", label: "Mon profil", icon: "user" },
  ];

  return (
    <SpaceShell space="parent" nav={nav}>
      {children}
    </SpaceShell>
  );
}
