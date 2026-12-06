import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Hotel, Plane } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { formatDate } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import type { Paginated } from '@/lib/types';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { BookingsListNav } from '@/features/bookings/BookingsListNav';
import type {
  FlightBookingRecord,
  HotelBookingRecord,
} from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

type RawSearchParams = Record<string, string | string[] | undefined>;

function readParam(params: RawSearchParams, key: string): string | undefined {
  const val = params[key];
  return Array.isArray(val) ? val[0] : val;
}

export default async function MyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const sp = await searchParams;
  const tab = readParam(sp, 'tab') === 'hotels' ? 'hotels' : 'flights';
  const rawFilter = readParam(sp, 'filter');
  const filter =
    rawFilter === 'upcoming' ||
    rawFilter === 'past' ||
    rawFilter === 'cancelled' ||
    rawFilter === 'all'
      ? rawFilter
      : 'upcoming';
  const page = Math.max(1, Number(readParam(sp, 'page') || 1) || 1);

  const user = await getSession();
  if (!user) {
    redirect(
      loginHref(`${ROUTES.bookings}?tab=${tab}&filter=${filter}&page=${page}`),
    );
  }

  const endpoint =
    tab === 'flights'
      ? `/api/flight-bookings?filter=${filter}&page=${page}`
      : `/api/hotel-bookings?filter=${filter}&page=${page}`;

  let data: Paginated<FlightBookingRecord> | Paginated<HotelBookingRecord>;
  try {
    data = await serverFetch<
      Paginated<FlightBookingRecord> | Paginated<HotelBookingRecord>
    >(endpoint);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(loginHref(`${ROUTES.bookings}?tab=${tab}&filter=${filter}`));
      }
      if (err.status === 403) redirect(ROUTES.forbidden);
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Could not load your bookings." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">My Bookings</h1>
        <p className="mt-1 text-sm text-muted">
          Track your upcoming trips, download flight e-tickets, or manage
          cancellations and refunds.
        </p>
      </div>

      <BookingsListNav activeTab={tab} activeFilter={filter} />

      {data.items.length === 0 ? (
        <Card>
          <EmptyState
            title={`No ${filter === 'all' ? '' : `${filter} `}${
              tab === 'flights' ? 'flight bookings' : 'hotel reservations'
            } found`}
            message={
              tab === 'flights'
                ? 'Search available flights to plan your next journey.'
                : 'Search available hotels to reserve your stay.'
            }
            action={
              <Link href={tab === 'flights' ? ROUTES.flights : ROUTES.hotels}>
                <Button variant="primary">
                  {tab === 'flights' ? 'Search Flights' : 'Search Hotels'}
                </Button>
              </Link>
            }
          />
        </Card>
      ) : tab === 'flights' ? (
        <div className="space-y-4">
          {(data.items as FlightBookingRecord[]).map((b) => (
            <Card
              key={b._id}
              className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Plane className="h-4 w-4 text-primary" />
                  <span className="font-mono text-sm font-semibold text-foreground">
                    {b.bookingReference || 'Pending Reference'}
                  </span>
                  <BookingStatusBadge status={b.status} />
                  {b.tripType === 'ROUND_TRIP' && (
                    <Badge variant="primary">Round Trip</Badge>
                  )}
                </div>

                <p className="text-base font-semibold text-foreground">
                  {b.departureAirport} &rarr; {b.arrivalAirport}
                  <span className="ml-2 text-sm font-normal text-muted">
                    {b.airlineName || 'Airline'} {b.flightNumber}
                  </span>
                </p>

                <p className="text-xs text-muted">
                  Departure:{' '}
                  <LocalDateTime
                    utc={b.departureTime}
                    zone={b.departureTimeZone || 'UTC'}
                  />
                  {b.returnDepartureTime && (
                    <>
                      {' '}
                      &middot; Return:{' '}
                      <LocalDateTime
                        utc={b.returnDepartureTime}
                        zone={b.arrivalTimeZone || 'UTC'}
                      />
                    </>
                  )}
                </p>

                <p className="text-xs text-muted">
                  {b.passengers.length} passenger(s) &middot; {b.cabinClass}
                </p>
              </div>

              <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                <span className="text-base font-semibold text-foreground">
                  <Money amount={b.totalAmount} currency={b.currency} />
                </span>
                <div className="flex flex-wrap gap-2">
                  {b.status === 'PENDING_PAYMENT' && (
                    <Link href={ROUTES.checkoutFlight(b._id)}>
                      <Button size="sm" variant="primary">
                        Complete Payment
                      </Button>
                    </Link>
                  )}
                  <Link href={ROUTES.flightBookingDetail(b._id)}>
                    <Button size="sm" variant="secondary">
                      <span>View Details</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {(data.items as HotelBookingRecord[]).map((b) => {
            const totalGuests = b.rooms.reduce(
              (sum, r) => sum + (r.adults ?? 1) + (r.childrenAges?.length ?? 0),
              0,
            );
            return (
              <Card
                key={b._id}
                className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Hotel className="h-4 w-4 text-primary" />
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {b.bookingReference || 'Pending Reference'}
                    </span>
                    <BookingStatusBadge status={b.status} />
                  </div>

                  <p className="text-base font-semibold text-foreground">
                    {b.hotelName || 'Hotel Reservation'}
                  </p>

                  <p className="text-xs text-muted">
                    {formatDate(b.checkIn)} &rarr; {formatDate(b.checkOut)} (
                    {b.nights} {b.nights === 1 ? 'night' : 'nights'})
                  </p>

                  <p className="text-xs text-muted">
                    {b.rooms.length} room(s) &middot; {totalGuests} guest(s)
                  </p>
                </div>

                <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <span className="text-base font-semibold text-foreground">
                    <Money amount={b.totalAmount} currency={b.currency} />
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {b.status === 'PENDING_PAYMENT' && (
                      <Link href={ROUTES.checkoutHotel(b._id)}>
                        <Button size="sm" variant="primary">
                          Complete Payment
                        </Button>
                      </Link>
                    )}
                    <Link href={ROUTES.hotelBookingDetail(b._id)}>
                      <Button size="sm" variant="secondary">
                        <span>View Details</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Pagination page={data.page} totalPages={data.totalPages} />
    </div>
  );
}