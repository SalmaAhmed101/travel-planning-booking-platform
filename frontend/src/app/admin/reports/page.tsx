// Owner: M7 (Req: GEN-10). Dynamic SSR: moderation queue (admin only via the admin layout).
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { serverFetch } from '@/lib/server-api';
import type { Paginated } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/Pagination';
import { formatDay } from '@/features/community/blog-utils';
import { ReportActions } from '@/features/community/ReportActions';
import {
  type AdminReport,
  parseReportType,
  REPORT_TYPE_LABEL,
  viewHref,
} from '@/features/community/report-utils';

export const metadata = { title: 'Reports' };

const TABS = [
  { label: 'Pending', value: 'PENDING' },
  { label: 'Resolved', value: 'RESOLVED' },
  { label: 'Dismissed', value: 'DISMISSED' },
  { label: 'All', value: 'ALL' },
];

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = (sp.status ?? 'PENDING').toUpperCase();

  const qs = new URLSearchParams();
  qs.set('page', String(page));
  if (['PENDING', 'RESOLVED', 'DISMISSED'].includes(status)) {
    qs.set('status', status);
  }

  let data: Paginated<AdminReport> | null = null;
  let errorMessage: string | null = null;
  try {
    data = await serverFetch<Paginated<AdminReport>>(`/api/admin/reports?${qs}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      redirect(loginHref('/admin/reports'));
    }
    if (e instanceof ApiError && e.status === 403) redirect('/forbidden');
    errorMessage =
      e instanceof ApiError ? e.message : 'Could not load the reports.';
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-foreground">Reports</h1>
        <Link
          href="/admin/content"
          className="text-sm font-medium text-primary hover:underline"
        >
          Moderate content by id
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={`/admin/reports?status=${tab.value}`}
            className={`rounded-full border px-3 py-1 text-sm ${
              status === tab.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-surface text-secondary-foreground hover:bg-surface-muted'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {errorMessage || !data ? (
        <div className="space-y-4">
          <ErrorState message={errorMessage ?? 'Something went wrong.'} />
          <div className="text-center">
            <Link
              href={`/admin/reports?status=${status}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Try again
            </Link>
          </div>
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No reports here"
          message="Nothing to review in this list."
        />
      ) : (
        <>
          <ul className="space-y-4">
            {data.items.map((r) => {
              const type = parseReportType(r.targetType);
              const view = viewHref(r.targetType, r.targetId);
              return (
                <li
                  key={r._id}
                  className="rounded-xl border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="primary">
                      {type ? REPORT_TYPE_LABEL[type] : r.targetType}
                    </Badge>
                    <Badge
                      variant={
                        r.status === 'PENDING'
                          ? 'warning'
                          : r.status === 'RESOLVED'
                            ? 'success'
                            : 'neutral'
                      }
                    >
                      {r.status === 'PENDING'
                        ? 'Pending'
                        : r.status === 'RESOLVED'
                          ? 'Resolved'
                          : 'Dismissed'}
                    </Badge>
                    <span className="text-xs text-muted">
                      Reported by {r.reporter?.fullName ?? 'Deleted user'}
                      {r.createdAt ? ` on ${formatDay(r.createdAt)}` : ''}
                    </span>
                  </div>

                  <p className="mt-3 whitespace-pre-wrap break-words text-sm text-foreground/90">
                    {r.reason}
                  </p>

                  {r.resolutionNote && r.status !== 'PENDING' && (
                    <p className="mt-2 text-xs text-muted">
                      Note: {r.resolutionNote}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                    {view && (
                      <Link href={view} className="text-primary hover:underline">
                        View content
                      </Link>
                    )}
                    <Link
                      href={`/admin/content?type=${r.targetType.toLowerCase()}&id=${r.targetId}`}
                      className="text-primary hover:underline"
                    >
                      Open in moderation
                    </Link>
                  </div>

                  {r.status === 'PENDING' && (
                    <div className="mt-4 border-t border-border pt-3">
                      <ReportActions
                        reportId={r._id}
                        targetType={r.targetType}
                        targetId={r.targetId}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Pagination page={data.page ?? page} totalPages={data.totalPages ?? 1} />
        </>
      )}
    </main>
  );
}