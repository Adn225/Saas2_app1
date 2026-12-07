"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useAction, useApi } from "@/lib/hooks";
import { t } from "@/lib/strings";
import type { User } from "@/lib/types";
import { ErrorState, FormError } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";

const ROLE_FILTERS = ["parent", "teacher", "ops_admin", "super_admin"] as const;

function UsersView() {
  const toast = useToast();
  const { user: me } = useAuth();
  // ?q=… permet d'arriver ici depuis un signalement avec la recherche déjà lancée.
  const initialQuery = useSearchParams().get("q") ?? "";
  const [input, setInput] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery);
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<User | null>(null);
  const [reason, setReason] = useState("");
  const { data, error, loading, reload } = useApi(() => api.admin.users({ q, role, page }), [q, role, page]);

  const change = useAction(async () => {
    if (!target) return;
    const next = target.status === "active" ? "suspended" : "active";
    await api.admin.setUserStatus(target.id, next, reason.trim());
    setTarget(null);
    toast.success(next === "suspended" ? "Compte suspendu." : "Compte réactivé.");
    reload();
  });

  const suspending = target?.status === "active";

  return (
    <>
      <PageHeader title="Utilisateurs" description="Recherchez un compte, consultez ses rôles, suspendez-le ou réactivez-le." />
      <form
        role="search"
        className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(input.trim());
          setPage(1);
        }}
      >
        <Input label="Recherche" type="search" name="q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Nom, e-mail ou téléphone" />
        <Select label="Rôle" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
          <option value="">Tous les rôles</option>
          {ROLE_FILTERS.map((r) => (
            <option key={r} value={r}>
              {t.roles[r]}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          <Icon name="search" />
          Rechercher
        </Button>
      </form>

      {loading && <SkeletonList rows={5} />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.results.length === 0 && (
        <EmptyState icon="users" title="Aucun compte trouvé">
          Vérifiez l&apos;orthographe ou élargissez la recherche.
        </EmptyState>
      )}
      {data && data.results.length > 0 && (
        <>
          <p className="mb-2 text-sm text-muted" role="status">
            {data.count} compte{data.count > 1 ? "s" : ""}
          </p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {data.results.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5" data-testid="user-row">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{user.full_name || "Nom non renseigné"}</p>
                    <Badge tone={user.status === "active" ? "success" : user.status === "suspended" ? "danger" : "neutral"}>{t.userStatus[user.status]}</Badge>
                  </div>
                  <p className="truncate text-sm text-muted">{[user.email, user.phone].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 text-[13px] text-muted">
                    {user.roles.length ? user.roles.map((r) => t.roles[r] ?? r).join(", ") : "Aucun rôle"} · inscrit le {formatDate(user.created_at)}
                  </p>
                </div>
                {user.id !== me?.id && user.status !== "deactivated" && (
                  <Button variant="secondary" size="sm" onClick={() => { change.clearError(); setReason(""); setTarget(user); }}>
                    {user.status === "active" ? "Suspendre" : "Réactiver"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
          </div>
        </>
      )}

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title={suspending ? "Suspendre ce compte ?" : "Réactiver ce compte ?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {t.actions.cancel}
            </Button>
            <Button variant={suspending ? "danger" : "primary"} loading={change.pending} onClick={() => change.run()}>
              {suspending ? "Suspendre le compte" : "Réactiver le compte"}
            </Button>
          </>
        }
      >
        <p className="text-sm">
          <strong>{target?.full_name || target?.email || target?.phone}</strong>{" "}
          {suspending ? "ne pourra plus se connecter et son profil sera retiré de la recherche." : "pourra de nouveau se connecter."}
        </p>
        <Textarea wrapperClassName="mt-4" label="Motif (journalisé)" name="reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="mt-3">
          <FormError error={change.error} />
        </div>
      </Modal>
    </>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<SkeletonList rows={5} />}>
      <UsersView />
    </Suspense>
  );
}
