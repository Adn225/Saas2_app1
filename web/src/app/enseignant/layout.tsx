import type { Metadata } from "next";
import { SpaceShell, type NavItem } from "@/components/layout/SpaceShell";

export const metadata: Metadata = { title: "Espace enseignant" };

const NAV: NavItem[] = [
  { href: "/enseignant", label: "Tableau de bord", short: "Accueil", icon: "home", primary: true },
  { href: "/enseignant/demandes", label: "Demandes de cours", short: "Demandes", icon: "inbox", primary: true },
  { href: "/enseignant/seances", label: "Séances", icon: "calendar", primary: true },
  { href: "/enseignant/revenus", label: "Revenus et retraits", short: "Revenus", icon: "wallet", primary: true },
  { href: "/enseignant/profil", label: "Mon profil public", icon: "user" },
  { href: "/enseignant/diplomes", label: "Diplômes", icon: "graduation" },
  { href: "/enseignant/disponibilites", label: "Disponibilités", icon: "clock" },
  { href: "/enseignant/verification", label: "Vérification", icon: "shield" },
];

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <SpaceShell space="teacher" nav={NAV}>
      {children}
    </SpaceShell>
  );
}
