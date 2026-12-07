"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api, toApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

interface ContactTeacherButtonProps {
  teacherId: string;
  teacherName: string;
  block?: boolean;
  size?: "sm" | "md" | "lg";
  label?: string;
}

/** Ouvre (ou retrouve) le fil avec un enseignant puis affiche la messagerie du parent. */
export function ContactTeacherButton({ teacherId, teacherName, block, size = "md", label = "Contacter" }: ContactTeacherButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { user, loading } = useAuth();
  const [pending, setPending] = useState(false);
  const [explain, setExplain] = useState(false);

  const contact = async () => {
    if (!user) {
      router.push(`/connexion?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!user.roles.includes("parent")) {
      setExplain(true);
      return;
    }
    setPending(true);
    try {
      const conversation = await api.messaging.open(teacherId);
      router.push(`/parent/messages?c=${conversation.id}`);
    } catch (e) {
      toast.error(toApiError(e).message);
      setPending(false);
    }
  };

  return (
    <>
      <Button variant="secondary" size={size} block={block} onClick={contact} loading={pending} disabled={loading}>
        {!pending && <Icon name="message" />}
        {label}
      </Button>
      <Modal
        open={explain}
        onClose={() => setExplain(false)}
        title="Messagerie réservée aux parents"
        footer={
          <>
            <Button variant="secondary" onClick={() => setExplain(false)}>
              Fermer
            </Button>
            <LinkButton href={`/bienvenue?next=${encodeURIComponent(pathname)}`}>Activer mon espace parent</LinkButton>
          </>
        }
      >
        <p>
          Seul un parent peut écrire à {teacherName}. Votre compte n&apos;a pas encore d&apos;espace parent : activez-le pour
          contacter un enseignant et réserver un cours.
        </p>
      </Modal>
    </>
  );
}
