import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return (
    <main id="contenu" className="mx-auto flex w-full max-w-lg flex-1 flex-col items-start justify-center px-4 py-20 sm:px-6">
      <p className="font-display text-sm font-semibold text-primary-text">Erreur 404</p>
      <h1 className="mt-2 text-3xl font-bold">Cette page est introuvable</h1>
      <p className="mt-3 text-muted">
        Le lien est peut-être incomplet, ou la page a été déplacée. Vous pouvez revenir à l&apos;accueil ou chercher
        directement un enseignant.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <LinkButton href="/">Retour à l&apos;accueil</LinkButton>
        <LinkButton href="/enseignants" variant="secondary">
          Trouver un enseignant
        </LinkButton>
      </div>
    </main>
  );
}
