// Owner: M2 (Req: ACC-14, ACC-15, ACC-16, ACC-07a)
// Dynamic SSR: admin-only data, filters and page come from the URL.
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { KeyRound, Search } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { formatDate } from '@/lib/format';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { AccountRowActions } from '@/features/accounts/AccountRowActions';
import { AdminPager } from '@/features/accounts/AdminPager';
import {
  accountsQuery,
  parseAccountFilters,
  roleLabel,
  ROLE_OPTIONS,
  statusLabel,
  STATUS_OPTIONS,
  type AdminAccount,
  type AdminAccountsPage,
} from '@/features/accounts/admin-accounts';

export const metadata: Metadata = {
  title: 'Accounts | Safarny Admin',
  robots: { index: false },
};

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  ACTIVE: 'success',
  SUSPENDED: 'danger',
  DEACTIVATED: 'neutral',
};

const columns: DataTableColumn<AdminAccount>[] = [
  {
    key: 'fullName',
    header: 'Name',
    render: (a) => (
      <div className="min-w-40">
        <p className="font-medium text-foreground">{a.fullName}</p>
        {a.mustChangePassword && (
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-warning">
            <KeyRound className="h-3 w-3" /> Must change password
          </p>
        )}
      </div>
    ),
  },
  { key: 'email', header: 'Email', render: (a) => <span className="whitespace-nowrap">{a.email}</span> },
  {
    key: 'role',
    header: 'Role',
    render: (a) => (
      <span className="whitespace-nowrap">{roleLabel(a.role)}</span>
    ),
  },
  {
    key: 'accountStatus',
    header: 'Status',
    render: (a) => (
      <Badge variant={STATUS_VARIANT[a.accountStatus] ?? 'neutral'}>
        {statusLabel(a.accountStatus)}
      </Badge>
    ),
  },
  {
    key: 'createdAt',
    header: 'Registered',
    render: (a) => (
      <span className="whitespace-nowrap text-muted">
        {a.createdAt ? formatDate(a.createdAt) : '—'}
      </span>
    ),
  },
  {
    key: 'lastLoginAt',
    header: 'Last sign-in',
    render: (a) => (
      <span className="whitespace-nowrap text-muted">
        {a.lastLoginAt ? formatDate(a.lastLoginAt) : 'Never'}
      </span>
    ),
  },
  {
    key: 'actions',
    header: 'Actions',
    className: 'text-right',
    render: (a) => <AccountRowActions account={a} />,
  },
];

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole('ADMIN');
  const filters = parseAccountFilters(await searchParams);

  let data: AdminAccountsPage;
  try {
    data = await serverFetch<AdminAccountsPage>(
      `/api/admin/accounts${accountsQuery(filters)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect(`/login?next=${encodeURIComponent(`/admin/accounts${accountsQuery(filters)}`)}`);
    }
    return <ErrorState message="The accounts could not be loaded. Please refresh the page." />;
  }

  // a page past the end (e.g. after a filter change): go to the last page
  if (data.items.length === 0 && data.total > 0 && filters.page > data.totalPages) {
    redirect(`/admin/accounts${accountsQuery(filters, { page: data.totalPages })}`);
  }

  const filtered = !!(filters.search || filters.role || filters.status);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Accounts
        </h1>
        <p className="mt-1 text-sm text-muted">
          Search all travellers, moderators and admins. Suspend or reactivate
          accounts and set temporary passwords.
        </p>
      </div>

      {/* plain GET form: the filters live in the URL, so results can be shared and reloaded */}
      <Card>
        <form
          method="get"
          action="/admin/accounts"
          role="search"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_auto]"
        >
          <label className="sr-only" htmlFor="accounts-search">
            Search by name or email
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="accounts-search"
              name="search"
              type="search"
              placeholder="Search by name or email"
              defaultValue={filters.search}
              maxLength={100}
              className="pl-9"
            />
          </div>
          <label className="sr-only" htmlFor="accounts-role">
            Role
          </label>
          <Select id="accounts-role" name="role" defaultValue={filters.role}>
            <option value="">All roles</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
          <label className="sr-only" htmlFor="accounts-status">
            Status
          </label>
          <Select id="accounts-status" name="status" defaultValue={filters.status}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1 lg:flex-none">
              Apply
            </Button>
            {filtered && (
              <Link
                href="/admin/accounts"
                className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground"
              >
                Clear
              </Link>
            )}
          </div>
        </form>
      </Card>

      {data.items.length === 0 ? (
        <EmptyState
          title={filtered ? 'No accounts match these filters' : 'No accounts yet'}
          message={filtered ? 'Try a different name, email, role or status.' : undefined}
        />
      ) : (
        <DataTable columns={columns} rows={data.items} rowKey={(a) => a.id} />
      )}

      <AdminPager
        page={data.page}
        totalPages={data.totalPages}
        total={data.total}
        pageSize={data.pageSize}
        hrefFor={(page) => `/admin/accounts${accountsQuery(filters, { page })}`}
      />
    </div>
  );
}
