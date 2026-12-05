// Owner: M1 (Req: GEN-07)
import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Activity, ChevronLeft, ChevronRight, Filter } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { LocalDateTime } from '@/components/ui/LocalDateTime';

export const dynamic = 'force-dynamic';

interface AuditLogItem {
  _id: string;
  adminId?:
    | string
    | {
        _id?: string;
        fullName?: string;
        email?: string;
      };
  action: string;
  targetType?: string;
  targetEntity?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface AuditLogsApiResponse {
  items?: AuditLogItem[];
  data?: AuditLogItem[];
  page?: number;
  pageSize?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
}

function buildAuditHref(params: {
  page?: number;
  action?: string;
  targetType?: string;
}): string {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.action) qs.set('action', params.action);
  if (params.targetType) qs.set('targetType', params.targetType);
  const query = qs.toString();
  return query ? `${ROUTES.adminAuditLogs}?${query}` : ROUTES.adminAuditLogs;
}

function formatActor(adminId: AuditLogItem['adminId']): string {
  if (!adminId) return 'System';
  if (typeof adminId === 'string') return adminId;
  return adminId.fullName || adminId.email || adminId._id || 'Admin';
}

function formatDetails(item: AuditLogItem): string {
  const payload = item.details ?? item.metadata;
  if (!payload || Object.keys(payload).length === 0) return '—';
  const entries = Object.entries(payload)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
  return entries.length > 0 ? entries.join(' · ') : '—';
}

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    action?: string;
    targetType?: string;
  }>;
}) {
  await requireRole('ADMIN');

  const resolvedParams = await searchParams;
  const page = Math.max(1, Number.parseInt(resolvedParams.page || '1', 10) || 1);
  const actionFilter = (resolvedParams.action || '').trim();
  const targetTypeFilter = (resolvedParams.targetType || '').trim();

  const apiQs = new URLSearchParams({
    page: String(page),
    pageSize: '10',
  });
  if (actionFilter) apiQs.set('action', actionFilter);
  if (targetTypeFilter) apiQs.set('targetType', targetTypeFilter);

  let response: AuditLogsApiResponse;
  try {
    response = await serverFetch<AuditLogsApiResponse>(
      `/api/admin/audit-logs?${apiQs.toString()}`,
    );
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(loginHref(ROUTES.adminAuditLogs));
      }
      if (err.status === 403) {
        redirect(ROUTES.forbidden);
      }
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Failed to load administrative audit logs." />;
  }

  const logs = response.items ?? response.data ?? [];
  const currentPage = response.page ?? page;
  const pageSize = response.pageSize ?? response.limit ?? 10;
  const total = response.total ?? logs.length;
  const totalPages =
    response.totalPages ?? Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Audit Logs
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted">
            Immutable trail of administrative actions across accounts, providers,
            and moderation ({total} total entries).
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <Card>
        <form
          method="GET"
          action={ROUTES.adminAuditLogs}
          className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4"
        >
          <div>
            <label
              htmlFor="audit-action"
              className="mb-1 block text-xs font-medium text-muted"
            >
              Action
            </label>
            <input
              id="audit-action"
              name="action"
              type="text"
              defaultValue={actionFilter}
              placeholder="e.g. ACCOUNT_SUSPENDED"
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="audit-target"
              className="mb-1 block text-xs font-medium text-muted"
            >
              Target Entity
            </label>
            <input
              id="audit-target"
              name="targetType"
              type="text"
              defaultValue={targetTypeFilter}
              placeholder="e.g. User, Airline, Hotel"
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-1 lg:col-span-2">
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              <Filter className="h-4 w-4" />
              <span>Filter</span>
            </button>
            {(actionFilter || targetTypeFilter) && (
              <Link
                href={ROUTES.adminAuditLogs}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted"
              >
                Reset
              </Link>
            )}
          </div>
        </form>
      </Card>

      {/* Audit Entries Table */}
      {logs.length === 0 ? (
        <Card>
          <EmptyState
            title="No audit logs found"
            message={
              actionFilter || targetTypeFilter
                ? 'No entries matched your current filter criteria.'
                : 'Administrative actions will appear here automatically once recorded.'
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Timestamp (UTC)</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((entry) => {
                  const targetLabel =
                    entry.targetType || entry.targetEntity || 'Resource';
                  return (
                    <tr
                      key={entry._id}
                      className="transition-colors hover:bg-surface-muted/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                        <LocalDateTime utc={entry.createdAt} zone="UTC" />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge variant="primary">{entry.action}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                        {formatActor(entry.adminId)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-foreground">
                        <span className="font-medium">{targetLabel}</span>
                        {entry.targetId && (
                          <span className="ml-1.5 font-mono text-muted">
                            #{entry.targetId.slice(-6)}
                          </span>
                        )}
                      </td>
                      <td className="max-w-md truncate px-4 py-3 text-xs text-muted">
                        {formatDetails(entry)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-muted/30 px-4 py-3 text-xs text-muted">
              <span>
                Page <strong className="text-foreground">{currentPage}</strong>{' '}
                of <strong className="text-foreground">{totalPages}</strong> (
                {total} entries)
              </span>

              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={buildAuditHref({
                      page: currentPage - 1,
                      action: actionFilter,
                      targetType: targetTypeFilter,
                    })}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-3 font-medium text-foreground hover:bg-surface-muted"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Previous</span>
                  </Link>
                ) : (
                  <span className="inline-flex h-8 cursor-not-allowed items-center gap-1 rounded-lg border border-border/50 px-3 opacity-50">
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Previous</span>
                  </span>
                )}

                {currentPage < totalPages ? (
                  <Link
                    href={buildAuditHref({
                      page: currentPage + 1,
                      action: actionFilter,
                      targetType: targetTypeFilter,
                    })}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-3 font-medium text-foreground hover:bg-surface-muted"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <span className="inline-flex h-8 cursor-not-allowed items-center gap-1 rounded-lg border border-border/50 px-3 opacity-50">
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}