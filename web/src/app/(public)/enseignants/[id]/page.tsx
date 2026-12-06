import type { Metadata } from "next";
import { TeacherProfile } from "./TeacherProfile";

export const metadata: Metadata = { title: "Profil enseignant" };

export default async function TeacherPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <TeacherProfile id={id} />
    </div>
  );
}
