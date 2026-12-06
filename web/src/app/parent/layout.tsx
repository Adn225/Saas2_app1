import type { Metadata } from "next";
import { SpaceShell, type NavItem } from "@/components/layout/SpaceShell";

export const metadata: Metadata = { title: "Espace parent" };

const NAV: NavItem[] = [
  { href: "/parent", label: "Tableau de bord", short: "Accueil", icon: "home", primary: true },
  { href: "/parent/reservations", label: "Réservations", short: "Cours", icon: "calendar", primary: true },
  { href: "/parent/enfants", label: "Mes enfants", short: "Enfants", icon: "users", primary: true },
  { href: "/parent/paiements", label: "Paiements et reçus", short: "Paiements", icon: "card", primary: true },
  { href: "/parent/profil", label: "Mon profil", short: "Profil", icon: "user", primary: true },
];

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <SpaceShell space="parent" nav={NAV}>
      {children}
    </SpaceShell>
  );
}
