// Owner: M2 (Req: ACC-15)
// Dynamic SSR: admin-only list of hotels and airlines; filters and page come from the URL.
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Hotel, Plane, Search, UserPlus } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { AdminPager } from '@/features/accounts/AdminPager';
import { ProviderRowActions } from '@/features/accounts/ProviderRowActions';
import {
  parseProviderFilters,
  providerDetails,
  providersQuery,
  type AdminProvider,
  type AdminProvidersPage,
} from '@/features/accounts/admin-providers';

export const metadata: Metadata = {
  title: 'Providers | Safarny Admin',
  robots: { index: false },
};

const columns: DataTableColumn<AdminProvider>[] = [
  {
    key: 'name',
    header: 'Name',
    render: (p) => (
      <div className="flex min-w-48 items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {p.type === 'hotel' ? (
            <Hotel className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plane className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
        <div>
          <p className="font-medium text-foreground">{p.name}</p>
          <p className="text-xs text-muted">{providerDetails(p)}</p>
        </div>
      </div>
    ),
  },
  {
    key: 'type',
    header: 'Type',
    render: (p) => (p.type === 'hotel' ? 'Hotel' : 'Airline'),
  },
  {
    key: 'isActive',
    header: 'Status',
    render: (p) =>
      p.isActive ? (
        <Badge variant="success">Active</Badge>
      ) : (
        <Badge variant="neutral">Deactivated</Badge>
      ),
  },
  {
    key: 'moderatorCount',
    header: 'Moderators',
    className: 'text-center',
    render: (p) => p.moderatorCount,
  },
  {
    key: 'actions',
    header: 'Actions',
    className: 'text-right',
    render: (p) => <ProviderRowActions provider={p} />,
  },
];

export default async function AdminProvidersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole('ADMIN');
  const filters = parseProviderFilters(await searchParams);

  let data: AdminProvidersPage;
  try {
    data = await serverFetch<AdminProvidersPage>(
      `/api/admin/providers${providersQuery(filters)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect(`/login?next=${encodeURIComponent(`/admin/providers${providersQuery(filters)}`)}`);
    }
    return <ErrorState message="The providers could not be loaded. Please refresh the page." />;
  }

  if (data.items.length === 0 && data.total > 0 && filters.page > data.totalPages) {
    redirect(`/admin/providers${providersQuery(filters, { page: data.totalPages })}`);
  }

  const filtered = !!(filters.search || filters.type || filters.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Providers
          </h1>
          <p className="mt-1 text-sm text-muted">
            Hotels and airlines on Safarny. A deactivated provider is hidden
            from search and cannot be booked; confirmed bookings stay valid.
          </p>
        </div>
        <Link
          href={ROUTES.adminModeratorsNew}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          <UserPlus className="h-4 w-4" /> New moderator
        </Link>
      </div>

      <Card>
        <form
          method="get"
          action="/admin/providers"
          role="search"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_11rem_11rem_auto]"
        >
          <label className="sr-only" htmlFor="providers-search">
            Search by name
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="providers-search"
              name="search"
              type="search"
              placeholder="Search by name"
              defaultValue={filters.search}
              maxLength={100}
              className="pl-9"
            />
          </div>
          <label className="sr-only" htmlFor="providers-type">
            Type
          </label>
          <Select id="providers-type" name="type" defaultValue={filters.type}>
            <option value="">Hotels and airlines</option>
            <option value="hotel">Hotels</option>
            <option value="airline">Airlines</option>
          </Select>
          <label className="sr-only" htmlFor="providers-status">
            Status
          </label>
          <Select id="providers-status" name="status" defaultValue={filters.status}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Deactivated</option>
          </Select>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1 lg:flex-none">
              Apply
            </Button>
            {filtered && (
              <Link
                href="/admin/providers"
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
          title={filtered ? 'No providers match these filters' : 'No hotels or airlines yet'}
          message={filtered ? 'Try a different name, type or status.' : undefined}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={data.items}
          rowKey={(p) => `${p.type}-${p.id}`}
        />
      )}

      <AdminPager
        page={data.page}
        totalPages={data.totalPages}
        total={data.total}
        pageSize={data.pageSize}
        hrefFor={(page) => `/admin/providers${providersQuery(filters, { page })}`}
      />
    </div>
  );
}
