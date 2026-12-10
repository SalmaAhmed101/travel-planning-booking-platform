// Owner: M2 (Req: ACC-14, GEN-05)
// Previous / next links that keep the current filters (works without JavaScript).
import Link from 'next/link';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const linkClass =
  'inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-secondary-foreground hover:bg-surface-muted';

export function AdminPager({
  page,
  totalPages,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <p className="text-sm text-muted">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={linkClass} rel="prev">
            <ChevronLeft className="h-4 w-4" /> Previous
          </Link>
        ) : (
          <span className={clsx(linkClass, 'pointer-events-none opacity-50')} aria-disabled="true">
            <ChevronLeft className="h-4 w-4" /> Previous
          </span>
        )}
        <span className="px-2 text-sm text-muted">
          Page {page} of {Math.max(totalPages, 1)}
        </span>
        {page < totalPages ? (
          <Link href={hrefFor(page + 1)} className={linkClass} rel="next">
            Next <ChevronRight className="h-4 w-4" />
          </Link>
        ) : (
          <span className={clsx(linkClass, 'pointer-events-none opacity-50')} aria-disabled="true">
            Next <ChevronRight className="h-4 w-4" />
          </span>
        )}
      </div>
    </nav>
  );
}
