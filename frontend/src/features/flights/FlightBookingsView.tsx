import { Plane } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Pagination } from '@/components/ui/Pagination';
import type { FlightDetails } from './details-data';
import {
  flightBookingsPageHref,
  type FlightBookingList,
  type FlightBookingRow,
} from './flight-bookings';
import { flightStatusLabel } from './flight-management-form';
import { CABINS } from './search-query';

const pageLink =
  'inline-flex min-h-10 items-center rounded-lg border bg-surface px-3 font-medium text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary';

const bookingColumns: DataTableColumn<FlightBookingRow>[] = [
  {
    key: 'bookingReference',
    header: 'Booking',
    className: 'w-2/5 align-top sm:w-1/3',
    render: (booking) => (
      <div className="space-y-1.5">
        <p className="font-semibold wrap-anywhere">
          {booking.bookingReference ?? 'Reference unavailable'}
        </p>
        <BookingStatusBadge status={booking.status} />
        <p className="text-xs text-muted">
          {CABINS[booking.cabinClass]} · {booking.seats} {booking.seats === 1 ? 'seat' : 'seats'}
        </p>
      </div>
    ),
  },
  {
    key: 'passengers',
    header: 'Passengers and seats',
    className: 'align-top',
    render: ({ passengers }) =>
      passengers.length ? (
        <ul className="divide-y divide-border">
          {passengers.map((passenger, index) => (
            <li
              key={index}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
            >
              <span className="min-w-0 font-medium wrap-anywhere">
                {passenger.firstName} {passenger.lastName}
              </span>
              <span className="text-xs text-muted wrap-anywhere">
                {passenger.seatNumber ? `Seat ${passenger.seatNumber}` : 'Seat unavailable'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Passenger information unavailable.</p>
      ),
  },
];

export function FlightBookingsView({
  flight,
  bookings,
  path,
  exportAction,
}: {
  flight?: FlightDetails;
  bookings: FlightBookingList;
  path: string;
  exportAction: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-5">
      <Card className="space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold sm:text-3xl">Flight bookings</h1>
            {flight && (
              <p className="mt-1 text-sm text-muted">
                {flight.airline.name} · Flight {flight.flightNumber}
              </p>
            )}
          </div>
          {exportAction}
        </header>
        {flight ? (
          <div className="grid gap-4 border-t pt-4 md:grid-cols-[1fr_1fr_auto]">
            {(['departure', 'arrival'] as const).map((leg) => {
              const airport = flight[`${leg}Airport`];
              return (
                <div key={leg} className="min-w-0 text-sm">
                  <p className="flex items-center gap-2 font-medium capitalize">
                    <Plane size={16} className="text-primary" aria-hidden="true" />
                    {leg} · {airport.iataCode}
                  </p>
                  <p className="mt-1">{airport.name}</p>
                  <p className="text-muted">
                    <LocalDateTime utc={flight[`${leg}Time`]} zone={airport.timeZone} />
                  </p>
                </div>
              );
            })}
            <div>
              <Badge variant={flight.status === 'SCHEDULED' ? 'primary' : 'neutral'}>
                {flightStatusLabel[flight.status]}
              </Badge>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Flight overview unavailable. Bookings and export are still available.
          </p>
        )}
      </Card>

      <section className="space-y-3" aria-labelledby="flight-booking-availability">
        <h2 id="flight-booking-availability" className="text-lg font-semibold">
          Remaining seats
        </h2>
        {bookings.cabins.length ? (
          <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            {bookings.cabins.map((cabin) => (
              <li key={cabin.cabinClass} className="min-w-0">
                <Card padding="sm" className="h-full space-y-1">
                  <h3 className="text-sm font-medium text-muted">{CABINS[cabin.cabinClass]}</h3>
                  <p className="text-lg font-semibold tabular-nums">
                    {cabin.availableSeats}
                    <span className="ml-1.5 text-xs font-normal text-muted">available</span>
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <Card padding="sm">
            <p className="text-sm text-muted">No cabin inventory available.</p>
          </Card>
        )}
      </section>

      <section className="min-w-0 space-y-3" aria-labelledby="flight-passengers">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="flight-passengers" className="text-lg font-semibold">
            Bookings and passengers
          </h2>
          <span className="text-sm text-muted">
            {bookings.total} {bookings.total === 1 ? 'booking' : 'bookings'}
          </span>
        </div>
        {bookings.items.length ? (
          <DataTable columns={bookingColumns} rows={bookings.items} />
        ) : (
          <Card>
            <EmptyState
              title="No bookings to display"
              message="Confirmed and cancelled bookings for this flight will appear here."
            />
          </Card>
        )}
        {bookings.totalPages > 1 && (
          <nav
            aria-label="Booking pages"
            className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted"
          >
            {bookings.page > 1 && (
              <Link
                className={pageLink}
                href={flightBookingsPageHref(path, bookings.page - 1)}
                prefetch={false}
                rel="prev"
              >
                Previous
              </Link>
            )}
            <Pagination page={bookings.page} totalPages={bookings.totalPages} />
            {bookings.page < bookings.totalPages && (
              <Link
                className={pageLink}
                href={flightBookingsPageHref(path, bookings.page + 1)}
                prefetch={false}
                rel="next"
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
