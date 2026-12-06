"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDateCompact } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { ErrorState } from "@/components/ui/Alert";
import { PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SkeletonList } from "@/components/ui/Spinner";

function summarize(metadata: Record<string, unknown>): string {
  return Object.entries(metadata)
    .filter(([, value]) => value !== "" && value != null)
    .map(([key, value]) => `${key} : ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
    .join(" · ");
}

export default function AuditLogPage() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi(() => api.admin.auditLogs(page), [page]);

  return (
    <>
      <PageHeader title="Journal d'audit" description="Trace des actions sensibles : connexions, décisions de vérification, paiements, suspensions. Réservé aux super-administrateurs." />
      {loading && <SkeletonList rows={6} />}
      {error &&
        (error.status === 403 ? (
          <EmptyState icon="lock" title="Accès réservé aux super-administrateurs">
            Votre rôle ne permet pas de consulter le journal d&apos;audit.
          </EmptyState>
        ) : (
          <ErrorState error={error} onRetry={reload} />
        ))}
      {data && data.results.length === 0 && <EmptyState icon="list" title="Journal vide" />}
      {data && data.results.length > 0 && (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {data.results.map((log) => {
              const details = summarize(log.metadata);
              return (
                <li key={log.id} className="grid gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[150px_1fr] sm:px-5">
                  <time dateTime={log.created_at} className="text-muted">
                    {formatDateCompact(log.created_at)}
                  </time>
                  <div className="min-w-0">
                    <p>
                      <span className="font-mono font-medium">{log.action}</span>
                      <span className="text-muted"> par {log.actor_name ?? "système"}</span>
                    </p>
                    {(log.target_type || details) && (
                      <p className="break-words text-[13px] text-muted">
                        {log.target_type && `${log.target_type} ${log.target_id.slice(0, 8)}`}
                        {log.target_type && details && " — "}
                        {details}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <Pagination page={page} count={data.count} pageSize={20} onChange={setPage} />
          </div>
        </>
      )}
    </>
  );
}
