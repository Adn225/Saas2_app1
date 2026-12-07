"use client";

import { useConversations } from "@/lib/messaging";
import { SpaceShell, type NavItem } from "@/components/layout/SpaceShell";

export function TeacherShell({ children }: { children: React.ReactNode }) {
  const { unread } = useConversations();

  const nav: NavItem[] = [
    { href: "/enseignant", label: "Tableau de bord", short: "Accueil", icon: "home", primary: true },
    { href: "/enseignant/demandes", label: "Demandes de cours", short: "Demandes", icon: "inbox", primary: true },
    { href: "/enseignant/messages", label: "Messages", icon: "message", primary: true, badge: unread },
    { href: "/enseignant/seances", label: "Séances", icon: "calendar", primary: true },
    { href: "/enseignant/revenus", label: "Revenus et retraits", icon: "wallet" },
    { href: "/enseignant/profil", label: "Mon profil public", icon: "user" },
    { href: "/enseignant/diplomes", label: "Diplômes", icon: "graduation" },
    { href: "/enseignant/disponibilites", label: "Disponibilités", icon: "clock" },
    { href: "/enseignant/verification", label: "Vérification", icon: "shield" },
  ];

  return (
    <SpaceShell space="teacher" nav={nav}>
      {children}
    </SpaceShell>
  );
}
