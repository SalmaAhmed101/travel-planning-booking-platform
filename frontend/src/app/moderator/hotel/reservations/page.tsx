// Owner: M4 (Req: HTL-22) - Dynamic SSR
import type { Metadata } from 'next';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { BookingStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Money } from '@/components/ui/Money';
import { Select } from '@/components/ui/Select';
import { firstValue } from '@/features/hotels/search';
import {
  HotelReservation,
  HotelReservationsResponse,
} from '@/features/hotels/reservations-types';

export const metadata: Metadata = {
  title: 'Reservations | Safarny',
  robots: { index: false, follow: false },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ['CONFIRMED', 'COMPLETED', 'CANCELLED'] as const;
const STATUS_LABEL: Record<(typeof STATUSES)[number], string> = {
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Row = HotelReservation & Record<string, unknown>;

function roomLine(r: HotelReservation['rooms'][number]): string {
  const kids = r.childrenAges.length;
  const parts = [`${r.adults} adult${r.adults === 1 ? '' : 's'}`];
  if (kids > 0) parts.push(`${kids} child${kids === 1 ? '' : 'ren'}`);
  return `Room ${r.roomNumber} (${r.type}) · ${parts.join(', ')}`;
}

const columns: DataTableColumn<Row>[] = [
  {
    key: 'guest',
    header: 'Guest',
    render: (r) =>
      r.guest ? (
        <div className="min-w-0">
          <div className="font-medium text-foreground">{r.guest.fullName}</div>
          <div className="break-all text-xs text-muted">{r.guest.email}</div>
          {r.guest.phone && <div className="text-xs text-muted">{r.guest.phone}</div>}
        </div>
      ) : (
        <span className="text-muted">Unknown guest</span>
      ),
  },
  {
    key: 'rooms',
    header: 'Rooms',
    render: (r) => (
      <ul className="space-y-1">
        {r.rooms.map((room) => (
          <li key={room.roomId}>{roomLine(room)}</li>
        ))}
      </ul>
    ),
  },
  {
    key: 'dates',
    header: 'Dates',
    render: (r) => (
      <div className="whitespace-nowrap">
        <div>
          {formatDate(r.checkIn)} → {formatDate(r.checkOut)}
        </div>
        <div className="text-xs text-muted">
          {r.nights} night{r.nights === 1 ? '' : 's'}
        </div>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (r) => <BookingStatusBadge status={r.status} />,
  },
  {
    key: 'total',
    header: 'Total',
    className: 'text-right',
    render: (r) => <Money amount={r.totalAmount} currency={r.currency} />,
  },
  {
    key: 'ref',
    header: 'Reference',
    render: (r) => (
      <span className="font-mono text-xs">{r.bookingReference ?? '—'}</span>
    ),
  },
];

export default async function ModeratorReservationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;
  const raw = await searchParams;

  const rawStatus = firstValue(raw.status)?.trim() ?? '';
  const rawFrom = firstValue(raw.from)?.trim() ?? '';
  const rawTo = firstValue(raw.to)?.trim() ?? '';
  const page = Math.max(1, Number.parseInt(firstValue(raw.page) ?? '1', 10) || 1);

  const status = (STATUSES as readonly string[]).includes(rawStatus) ? rawStatus : '';
  const from = DATE.test(rawFrom) ? rawFrom : '';
  const to = DATE.test(rawTo) ? rawTo : '';

  if (!hotelId) {
    return (
      <Card role="status">
        <EmptyState
          title="No hotel assigned"
          message="Ask an administrator to assign a hotel to your moderator account."
        />
      </Card>
    );
  }

  let formError: string | null = null;
  if (from && to && to < from) formError = 'The end date cannot be before the start date.';

  const filters = new URLSearchParams();
  if (status) filters.set('status', status);
  if (from) filters.set('from', from);
  if (to) filters.set('to', to);
  const hasFilters = filters.size > 0;

  let result: HotelReservationsResponse | null = null;
  let errorMessage: string | null = null;
  if (!formError) {
    try {
      const qs = new URLSearchParams(filters);
      qs.set('page', String(page));
      result = await serverFetch<HotelReservationsResponse>(
        `/api/hotels/${hotelId}/reservations?${qs.toString()}`,
      );
    } catch (err) {
      errorMessage =
        err instanceof ApiError && err.status === 400
          ? err.message
          : 'We could not load the reservations.';
    }
  }

  const pageHref = (p: number) => {
    const qs = new URLSearchParams(filters);
    qs.set('page', String(p));
    return `/moderator/hotel/reservations?${qs.toString()}`;
  };

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">Reservations</h1>
        <p className="mt-1 text-sm text-muted">
          Guests who booked your hotel. Filter by status or by the dates of their stay.
        </p>
      </header>

      <Card padding="sm">
        <form method="get" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <FormField label="Status" htmlFor="status">
            <Select id="status" name="status" defaultValue={status}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Stay from" htmlFor="from">
            <Input id="from" name="from" type="date" defaultValue={from} />
          </FormField>
          <FormField label="Stay until" htmlFor="to">
            <Input id="to" name="to" type="date" defaultValue={to} />
          </FormField>
          <Button type="submit">Apply filters</Button>
          {hasFilters && (
            <Link
              href="/moderator/hotel/reservations"
              className="text-sm font-medium text-primary hover:underline"
            >
              Clear filters
            </Link>
          )}
        </form>
      </Card>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {formError}
        </div>
      )}

      {errorMessage && <ErrorState message={errorMessage} />}

      {result && result.items.length === 0 && (
        <EmptyState
          title={hasFilters ? 'No reservations match' : 'No reservations yet'}
          message={
            hasFilters
              ? 'Try a different status or date range.'
              : 'Confirmed bookings for your hotel will appear here.'
          }
        />
      )}

      {result && result.items.length > 0 && (
        <section aria-label="Reservations" className="space-y-4">
          <p className="text-sm text-muted">
            {result.total} reservation{result.total === 1 ? '' : 's'}
          </p>
          <DataTable
            columns={columns}
            rows={result.items as Row[]}
            rowKey={(r) => r.bookingId}
          />
          {result.totalPages > 1 && (
            <nav
              aria-label="Reservation pages"
              className="flex items-center justify-between text-sm"
            >
              {result.page > 1 ? (
                <Link
                  href={pageHref(result.page - 1)}
                  className="font-medium text-primary hover:underline"
                >
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted">
                Page {result.page} of {result.totalPages}
              </span>
              {result.page < result.totalPages ? (
                <Link
                  href={pageHref(result.page + 1)}
                  className="font-medium text-primary hover:underline"
                >
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
