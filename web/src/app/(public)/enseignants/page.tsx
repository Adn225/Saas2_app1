import type { Metadata } from "next";
import { Suspense } from "react";
import { SkeletonList } from "@/components/ui/Spinner";
import { TeacherSearch } from "./TeacherSearch";

export const metadata: Metadata = {
  title: "Trouver un enseignant",
  description: "Recherchez un enseignant vérifié par matière, niveau, commune et tarif.",
};

export default function TeachersPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-bold sm:text-[28px]">Trouver un enseignant</h1>
      <p className="mt-1.5 text-muted">Les profils vérifiés par notre équipe apparaissent en premier.</p>
      <Suspense fallback={<div className="mt-6"><SkeletonList rows={4} /></div>}>
        <TeacherSearch />
      </Suspense>
    </div>
  );
}
