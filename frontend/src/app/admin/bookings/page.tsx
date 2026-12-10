// Owner: M2 (Req: ACC-17)
// Dynamic SSR: read-only list of every flight and hotel booking; filters and page come from the URL.
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertCircle, Eye, Hotel, Plane } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { formatDate } from '@/lib/format';
import type { BookingStatus } from '@/lib/types';
import { BookingStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/Input';
import { formatLocal } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { Select } from '@/components/ui/Select';
import { AdminPager } from '@/features/accounts/AdminPager';
import {
  BOOKING_STATUSES,
  bookingSummary,
  bookingsQuery,
  dateRangeError,
  parseBookingFilters,
  statusLabel,
  type AdminBooking,
  type AdminBookingsPage,
} from '@/features/accounts/admin-bookings';

export const metadata: Metadata = {
  title: 'Bookings | Safarny Admin',
  robots: { index: false },
};

function travelDates(b: AdminBooking): string {
  if (b.flight?.departureTime && b.flight.departureTimeZone) {
    // shown in the departure airport's own time zone, like the rest of the site
    return formatLocal(b.flight.departureTime, b.flight.departureTimeZone, 'd MMM yyyy, HH:mm zzz');
  }
  if (b.hotel?.checkIn) {
    const inDate = formatDate(b.hotel.checkIn, 'd MMM yyyy');
    return b.hotel.checkOut ? `${inDate} → ${formatDate(b.hotel.checkOut, 'd MMM yyyy')}` : inDate;
  }
  return '—';
}

const columns: DataTableColumn<AdminBooking>[] = [
  {
    key: 'reference',
    header: 'Booking',
    render: (b) => (
      <div className="min-w-32">
        <p className="font-mono text-sm font-medium text-foreground">
          {b.reference ?? <span className="font-sans text-muted">No reference yet</span>}
        </p>
        <p className="text-xs text-muted">
          Booked {b.createdAt ? formatLocal(b.createdAt, 'UTC', 'd MMM yyyy, HH:mm') + ' UTC' : '—'}
        </p>
      </div>
    ),
  },
  {
    key: 'bookingType',
    header: 'Type',
    render: (b) => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {b.bookingType === 'FLIGHT' ? (
          <Plane className="h-4 w-4 text-muted" aria-hidden="true" />
        ) : (
          <Hotel className="h-4 w-4 text-muted" aria-hidden="true" />
        )}
        {b.bookingType === 'FLIGHT' ? 'Flight' : 'Hotel'}
      </span>
    ),
  },
  {
    key: 'user',
    header: 'Traveller',
    render: (b) =>
      b.user ? (
        <div>
          <p className="whitespace-nowrap text-foreground">{b.user.fullName}</p>
          <p className="whitespace-nowrap text-xs text-muted">{b.user.email}</p>
        </div>
      ) : (
        <span className="text-muted">Unknown user</span>
      ),
  },
  {
    key: 'provider',
    header: 'Provider',
    render: (b) => (
      <div className="min-w-40">
        <p className="text-foreground">{b.provider ?? '—'}</p>
        <p className="text-xs text-muted">{bookingSummary(b)}</p>
      </div>
    ),
  },
  {
    key: 'travel',
    header: 'Travel dates',
    render: (b) => <span className="whitespace-nowrap">{travelDates(b)}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    render: (b) => (
      <span className="whitespace-nowrap">
        <BookingStatusBadge status={b.status as BookingStatus} />
      </span>
    ),
  },
  {
    key: 'totalAmount',
    header: 'Total',
    className: 'text-right',
    render: (b) => <Money amount={b.totalAmount} currency={b.currency ?? undefined} />,
  },
];

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole('ADMIN');
  const filters = parseBookingFilters(await searchParams);
  const rangeError = dateRangeError(filters);

  let data: AdminBookingsPage | null = null;
  if (!rangeError) {
    try {
      data = await serverFetch<AdminBookingsPage>(`/api/admin/bookings${bookingsQuery(filters)}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        redirect(`/login?next=${encodeURIComponent(`/admin/bookings${bookingsQuery(filters)}`)}`);
      }
      return <ErrorState message="The bookings could not be loaded. Please refresh the page." />;
    }
    if (data.items.length === 0 && data.total > 0 && filters.page > data.totalPages) {
      redirect(`/admin/bookings${bookingsQuery(filters, { page: data.totalPages })}`);
    }
  }

  const filtered = !!(filters.type || filters.status || filters.from || filters.to);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Bookings</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <Eye className="h-4 w-4" aria-hidden="true" />
          Read-only view of every flight and hotel booking on the platform.
        </p>
      </div>

      <Card>
        <form
          method="get"
          action="/admin/bookings"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[10rem_12rem_1fr_1fr_auto]"
        >
          <div>
            <label htmlFor="bookings-type" className="mb-1 block text-xs font-medium text-muted">
              Type
            </label>
            <Select id="bookings-type" name="type" defaultValue={filters.type}>
              <option value="">Flights and hotels</option>
              <option value="FLIGHT">Flights</option>
              <option value="HOTEL">Hotels</option>
            </Select>
          </div>
          <div>
            <label htmlFor="bookings-status" className="mb-1 block text-xs font-medium text-muted">
              Status
            </label>
            <Select id="bookings-status" name="status" defaultValue={filters.status}>
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="bookings-from" className="mb-1 block text-xs font-medium text-muted">
              Travel date from
            </label>
            <Input id="bookings-from" name="from" type="date" defaultValue={filters.from} hasError={!!rangeError} />
          </div>
          <div>
            <label htmlFor="bookings-to" className="mb-1 block text-xs font-medium text-muted">
              Travel date to
            </label>
            <Input id="bookings-to" name="to" type="date" defaultValue={filters.to} hasError={!!rangeError} />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1 lg:flex-none">
              Apply
            </Button>
            {filtered && (
              <Link
                href="/admin/bookings"
                className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-muted hover:text-foreground"
              >
                Clear
              </Link>
            )}
          </div>
        </form>
        {rangeError && (
          <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-danger">
            <AlertCircle className="h-4 w-4" /> {rangeError}
          </p>
        )}
      </Card>

      {data && (
        <>
          {data.items.length === 0 ? (
            <EmptyState
              title={filtered ? 'No bookings match these filters' : 'No bookings yet'}
              message={filtered ? 'Try a different type, status or date range.' : undefined}
            />
          ) : (
            <DataTable columns={columns} rows={data.items} rowKey={(b) => `${b.bookingType}-${b.id}`} />
          )}
          <AdminPager
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            hrefFor={(page) => `/admin/bookings${bookingsQuery(filters, { page })}`}
          />
        </>
      )}
    </div>
  );
}
