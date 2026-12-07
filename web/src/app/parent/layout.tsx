import type { Metadata } from "next";
import { ConversationsProvider } from "@/lib/messaging";
import { ParentShell } from "./ParentShell";

export const metadata: Metadata = { title: "Espace parent" };

export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConversationsProvider role="parent">
      <ParentShell>{children}</ParentShell>
    </ConversationsProvider>
  );
}
