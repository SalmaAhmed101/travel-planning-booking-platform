// Owner: M2 (Req: GEN-07)
// Dynamic SSR: every admin and moderator action, newest first. The audit endpoint (Member 1)
// returns all entries; search, filters and 10-per-page paging are applied here.
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertCircle, Search } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/Input';
import { formatLocal } from '@/components/ui/LocalDateTime';
import { Select } from '@/components/ui/Select';
import { AdminPager } from '@/features/accounts/AdminPager';
import {
  actionLabel,
  actionTone,
  actor,
  auditQuery,
  filterAuditLogs,
  metadataNotes,
  parseAuditFilters,
  type AuditLogEntry,
} from '@/features/accounts/admin-audit';

export const metadata: Metadata = {
  title: 'Audit logs | Safarny Admin',
  robots: { index: false },
};

type Row = AuditLogEntry & Record<string, unknown>;

const columns: DataTableColumn<Row>[] = [
  {
    key: 'createdAt',
    header: 'When (UTC)',
    render: (e) => (
      <time dateTime={e.createdAt} className="whitespace-nowrap text-muted">
        {formatLocal(e.createdAt, 'UTC', 'd MMM yyyy, HH:mm:ss')}
      </time>
    ),
  },
  {
    key: 'performedBy',
    header: 'By',
    render: (e) => {
      const who = actor(e);
      return (
        <div>
          <p className="whitespace-nowrap text-foreground">{who.name}</p>
          <p className="whitespace-nowrap text-xs text-muted">{who.email}</p>
        </div>
      );
    },
  },
  {
    key: 'action',
    header: 'Action',
    render: (e) => (
      <Badge variant={actionTone(e.action) === 'neutral' ? 'neutral' : actionTone(e.action)}>
        <span className="whitespace-nowrap">{actionLabel(e.action)}</span>
      </Badge>
    ),
  },
  {
    key: 'target',
    header: 'Target',
    render: (e) => (
      <div>
        <p className="text-foreground">{e.targetEntity}</p>
        {e.targetId && <p className="font-mono text-xs text-muted">{e.targetId}</p>}
      </div>
    ),
  },
  {
    key: 'metadata',
    header: 'Details',
    render: (e) => {
      const notes = metadataNotes(e.metadata);
      return notes.length ? (
        <ul className="min-w-48 space-y-0.5 text-xs text-muted">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : (
        <span className="text-muted">—</span>
      );
    },
  },
];

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole('ADMIN');
  const filters = parseAuditFilters(await searchParams);
  const rangeError =
    filters.from && filters.to && filters.from > filters.to
      ? 'The "from" date must not be after the "to" date.'
      : null;

  let logs: AuditLogEntry[];
  try {
    logs = await serverFetch<AuditLogEntry[]>('/api/admin/audit-logs');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect(`/login?next=${encodeURIComponent(`/admin/audit-logs${auditQuery(filters)}`)}`);
    }
    return <ErrorState message="The audit log could not be loaded. Please refresh the page." />;
  }

  const result = filterAuditLogs(Array.isArray(logs) ? logs : [], rangeError ? { ...filters, from: '', to: '' } : filters);
  const filtered = !!(filters.search || filters.action || filters.from || filters.to);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Audit logs</h1>
        <p className="mt-1 text-sm text-muted">
          Every suspension, reactivation, password reset, moderator and provider
          change and content action, newest first. Passwords are never logged.
        </p>
      </div>

      <Card>
        <form
          method="get"
          action="/admin/audit-logs"
          role="search"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_13rem_10rem_10rem_auto]"
        >
          <div>
            <label htmlFor="audit-search" className="mb-1 block text-xs font-medium text-muted">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                id="audit-search"
                name="search"
                type="search"
                placeholder="Admin, target id, provider, reason…"
                defaultValue={filters.search}
                maxLength={100}
                className="pl-9"
              />
            </div>
          </div>
          <div>
            <label htmlFor="audit-action" className="mb-1 block text-xs font-medium text-muted">
              Action
            </label>
            <Select id="audit-action" name="action" defaultValue={filters.action}>
              <option value="">All actions</option>
              {result.actions.map((a) => (
                <option key={a} value={a}>
                  {actionLabel(a)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="audit-from" className="mb-1 block text-xs font-medium text-muted">
              From (UTC)
            </label>
            <Input id="audit-from" name="from" type="date" defaultValue={filters.from} hasError={!!rangeError} />
          </div>
          <div>
            <label htmlFor="audit-to" className="mb-1 block text-xs font-medium text-muted">
              To (UTC)
            </label>
            <Input id="audit-to" name="to" type="date" defaultValue={filters.to} hasError={!!rangeError} />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1 lg:flex-none">
              Apply
            </Button>
            {filtered && (
              <Link
                href="/admin/audit-logs"
                className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground"
              >
                Clear
              </Link>
            )}
          </div>
        </form>
        {rangeError && (
          <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-danger">
            <AlertCircle className="h-4 w-4" /> {rangeError} The dates were ignored.
          </p>
        )}
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          title={filtered ? 'No entries match these filters' : 'No admin actions yet'}
          message={filtered ? 'Try a different search, action or date range.' : undefined}
        />
      ) : (
        <DataTable columns={columns} rows={result.items as Row[]} rowKey={(e) => e._id} />
      )}

      <AdminPager
        page={result.page}
        totalPages={result.totalPages}
        total={result.total}
        pageSize={result.pageSize}
        hrefFor={(page) => `/admin/audit-logs${auditQuery(filters, { page })}`}
      />
    </div>
  );
}
