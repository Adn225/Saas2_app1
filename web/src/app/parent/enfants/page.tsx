"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAction, useApi, useReference } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { Child } from "@/lib/types";
import { ChildForm } from "@/components/bookings/ChildForm";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

export default function ChildrenPage() {
  const toast = useToast();
  const { levels, subjects } = useReference();
  const { data: children, error, loading, reload } = useApi(() => api.parent.children(), []);
  const [editing, setEditing] = useState<Child | "new" | null>(null);
  const [deleting, setDeleting] = useState<Child | null>(null);

  const remove = useAction(async (child: Child) => {
    await api.parent.deleteChild(child.id);
    setDeleting(null);
    toast.success(`${child.first_name} a été retiré de votre compte.`);
    reload();
  });

  const addButton = (
    <Button onClick={() => setEditing("new")}>
      <Icon name="plus" />
      Ajouter un enfant
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Mes enfants"
        description="Ces informations aident l'enseignant à préparer ses séances. Elles ne sont jamais publiques."
        action={children && children.length > 0 ? addButton : undefined}
      />

      {loading && <SkeletonList rows={2} />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {children && children.length === 0 && (
        <EmptyState icon="users" title="Aucun enfant enregistré" action={addButton}>
          Ajoutez votre enfant pour pouvoir réserver un cours en son nom.
        </EmptyState>
      )}
      {children && children.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {children.map((child) => {
            const weak = subjects.filter((s) => child.weak_subjects.includes(s.id)).map((s) => s.name);
            return (
              <li key={child.id} className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold">
                    {child.first_name} {child.last_name}
                  </p>
                  <p className="text-sm text-muted">
                    {[child.level_name ?? "Classe non précisée", child.school_name, child.birth_date && `né(e) le ${formatDate(child.birth_date)}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {weak.length > 0 && <p className="mt-2 text-sm">À renforcer : {weak.join(", ")}</p>}
                  {child.objectives && <p className="mt-1 text-sm text-muted">{child.objectives}</p>}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setEditing(child)} aria-label={`Modifier ${child.first_name}`}>
                    <Icon name="edit" size={16} />
                    {t.actions.edit}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => { remove.clearError(); setDeleting(child); }} aria-label={`Supprimer ${child.first_name}`}>
                    <Icon name="trash" size={16} />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Ajouter un enfant" : "Modifier la fiche"}>
        {editing !== null && (
          <ChildForm
            key={editing === "new" ? "new" : editing.id}
            child={editing === "new" ? undefined : editing}
            levels={levels}
            subjects={subjects}
            onCancel={() => setEditing(null)}
            onSaved={(saved) => {
              setEditing(null);
              toast.success(editing === "new" ? `${saved.first_name} a été ajouté.` : t.states.saved);
              reload();
            }}
          />
        )}
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer cette fiche ?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              {t.actions.cancel}
            </Button>
            <Button variant="danger" loading={remove.pending} onClick={() => deleting && remove.run(deleting)}>
              {t.actions.delete}
            </Button>
          </>
        }
      >
        <p>
          La fiche de <strong>{deleting?.first_name}</strong> sera supprimée. Un enfant lié à des réservations ne peut pas
          être supprimé.
        </p>
        <div className="mt-3">
          <FormError error={remove.error} />
        </div>
      </Modal>
    </>
  );
}
