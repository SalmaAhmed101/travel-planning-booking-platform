import React from 'react';
import { redirect } from 'next/navigation';
import { BarChart3, DollarSign, Receipt, TrendingUp } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Money } from '@/components/ui/Money';
import { AdminAnalyticsFilters } from '@/features/bookings/AdminAnalyticsFilters';

export const dynamic = 'force-dynamic';

type RawSearchParams = Record<string, string | string[] | undefined>;

interface ProviderAnalyticsRow extends Record<string, unknown> {
  providerId: string;
  providerName: string;
  providerType: 'airline' | 'hotel';
  totalBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  pendingBookings: number;
  expiredBookings: number;
  grossRevenue: number;
  refundedAmount: number;
  netRevenue: number;
}

interface AnalyticsResponse {
  period: { from: string | null; to: string | null };
  providerType: 'all' | 'airline' | 'hotel';
  currency: string;
  summary: {
    totalBookings: number;
    activeBookings: number;
    cancelledBookings: number;
    grossRevenue: number;
    totalRefunded: number;
    netRevenue: number;
  };
  providers: ProviderAnalyticsRow[];
}

function readParam(sp: RawSearchParams, key: string): string {
  const val = sp[key];
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  await requireRole('ADMIN');

  const sp = await searchParams;
  const from = readParam(sp, 'from');
  const to = readParam(sp, 'to');
  const rawType = readParam(sp, 'providerType');
  const providerType: 'all' | 'airline' | 'hotel' =
    rawType === 'airline' || rawType === 'hotel' ? rawType : 'all';

  const query = new URLSearchParams();
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (providerType !== 'all') query.set('providerType', providerType);

  let data: AnalyticsResponse;
  try {
    const qs = query.toString();
    data = await serverFetch<AnalyticsResponse>(
      qs ? `/api/admin/analytics?${qs}` : '/api/admin/analytics',
    );
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect(loginHref(ROUTES.adminAnalytics));
      if (err.status === 403) redirect(ROUTES.forbidden);
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Could not load admin analytics." />;
  }

  const columns: DataTableColumn<ProviderAnalyticsRow>[] = [
    {
      key: 'providerName',
      header: 'Provider',
      render: (row) => (
        <div className="font-medium text-foreground">{row.providerName}</div>
      ),
    },
    {
      key: 'providerType',
      header: 'Type',
      render: (row) => (
        <Badge variant={row.providerType === 'airline' ? 'primary' : 'neutral'}>
          {row.providerType === 'airline' ? 'Airline' : 'Hotel'}
        </Badge>
      ),
    },
    {
      key: 'totalBookings',
      header: 'Total',
    },
    {
      key: 'confirmedBookings',
      header: 'Confirmed / Completed',
      render: (row) => (
        <span>
          {row.confirmedBookings} / {row.completedBookings}
        </span>
      ),
    },
    {
      key: 'cancelledBookings',
      header: 'Cancelled',
    },
    {
      key: 'grossRevenue',
      header: 'Gross Revenue',
      render: (row) => (
        <Money amount={row.grossRevenue} currency={data.currency} />
      ),
    },
    {
      key: 'refundedAmount',
      header: 'Refunded',
      render: (row) => (
        <Money amount={row.refundedAmount} currency={data.currency} />
      ),
    },
    {
      key: 'netRevenue',
      header: 'Net Revenue',
      render: (row) => (
        <span className="font-semibold text-success">
          <Money amount={row.netRevenue} currency={data.currency} />
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          Platform Analytics
        </h1>
        <p className="mt-1 text-sm text-muted">
          Bookings volume and revenue breakdown per airline and hotel provider.
        </p>
      </div>

      <AdminAnalyticsFilters
        initialFrom={from}
        initialTo={to}
        initialProviderType={providerType}
      />

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Total Bookings</span>
            <BarChart3 className="h-4 w-4 text-primary" />
          </div>
          <p className="text-2xl font-bold text-foreground">
            {data.summary.totalBookings}
          </p>
          <p className="text-xs text-muted">
            {data.summary.activeBookings} confirmed/completed &middot;{' '}
            {data.summary.cancelledBookings} cancelled
          </p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Gross Revenue</span>
            <DollarSign className="h-4 w-4 text-primary" />
          </div>
          <p className="text-2xl font-bold text-foreground">
            <Money
              amount={data.summary.grossRevenue}
              currency={data.currency}
            />
          </p>
          <p className="text-xs text-muted">Paid bookings before refunds</p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Total Refunded</span>
            <Receipt className="h-4 w-4 text-warning" />
          </div>
          <p className="text-2xl font-bold text-foreground">
            <Money
              amount={data.summary.totalRefunded}
              currency={data.currency}
            />
          </p>
          <p className="text-xs text-muted">Completed Stripe refunds</p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Net Revenue</span>
            <TrendingUp className="h-4 w-4 text-success" />
          </div>
          <p className="text-2xl font-bold text-success">
            <Money amount={data.summary.netRevenue} currency={data.currency} />
          </p>
          <p className="text-xs text-muted">Gross minus refunded</p>
        </Card>
      </div>

      {/* Per-Provider Breakdown */}
      {data.providers.length === 0 ? (
        <Card>
          <EmptyState
            title="No booking activity in this period"
            message="Adjust the date range or provider filter to view bookings and revenue."
          />
        </Card>
      ) : (
        <DataTable
          columns={columns}
          rows={data.providers}
          rowKey={(row) => `${row.providerType}-${row.providerId}`}
        />
      )}
    </div>
  );
}