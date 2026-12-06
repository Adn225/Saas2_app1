import { t } from "@/lib/strings";
import { Button } from "./Button";

interface PaginationProps {
  page: number;
  count: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, count, pageSize, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4 pt-2">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {t.actions.previous}
      </Button>
      <p className="text-sm text-muted" aria-current="page">
        Page {page} sur {pages}
      </p>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        {t.actions.next}
      </Button>
    </nav>
  );
}
