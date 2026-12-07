import type { Metadata } from "next";
import { ConversationsProvider } from "@/lib/messaging";
import { TeacherShell } from "./TeacherShell";

export const metadata: Metadata = { title: "Espace enseignant" };

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConversationsProvider role="teacher">
      <TeacherShell>{children}</TeacherShell>
    </ConversationsProvider>
  );
}
