"use client";

import { useState } from "react";
import { fetchProtectedBlob, toApiError } from "@/lib/api";
import { Icon } from "./icons";
import { Spinner } from "./Spinner";
import { useToast } from "./Toast";

/**
 * Ouvre un justificatif privé : le fichier n'a pas d'URL publique, il est récupéré avec le jeton
 * puis affiché via une URL d'objet temporaire (révoquée après une minute).
 */
export function DocumentLink({ downloadUrl, filename }: { downloadUrl: string; filename: string }) {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  const open = async () => {
    setPending(true);
    try {
      const blob = await fetchProtectedBlob(downloadUrl);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      // PDF et images : ouverture dans un nouvel onglet ; autres formats : téléchargement.
      if (!/^(application\/pdf|image\/)/.test(blob.type)) link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast.error(toApiError(e).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      onClick={open}
      disabled={pending}
      aria-busy={pending || undefined}
      className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-primary-text underline-offset-4 hover:underline disabled:opacity-60"
    >
      {pending ? <Spinner size={15} /> : <Icon name="file" size={15} />}
      <span className="truncate">{filename || "Ouvrir le document"}</span>
    </button>
  );
}
