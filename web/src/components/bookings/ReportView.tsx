import { formatDate } from "@/lib/format";
import type { SessionReport } from "@/lib/types";

const ENGAGEMENT = ["", "Très faible", "Faible", "Correcte", "Bonne", "Excellente"];

export function ReportView({ report }: { report: SessionReport }) {
  return (
    <div className="rounded-lg bg-surface-2 p-3.5 text-sm" data-testid="session-report">
      <p className="font-semibold">Rapport de séance · {formatDate(report.created_at)}</p>
      <dl className="mt-2 space-y-2">
        <div>
          <dt className="text-[13px] text-muted">Chapitres abordés</dt>
          <dd>{report.chapters_covered}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">Bilan</dt>
          <dd className="whitespace-pre-line">{report.summary}</dd>
        </div>
        {report.homework && (
          <div>
            <dt className="text-[13px] text-muted">Travail à faire</dt>
            <dd className="whitespace-pre-line">{report.homework}</dd>
          </div>
        )}
        <div>
          <dt className="text-[13px] text-muted">Implication de l&apos;élève</dt>
          <dd>
            {ENGAGEMENT[report.student_engagement]} ({report.student_engagement}/5)
          </dd>
        </div>
      </dl>
    </div>
  );
}
