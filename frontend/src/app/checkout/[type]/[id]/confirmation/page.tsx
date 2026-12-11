import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CheckCircle2, Download, Hotel, Plane } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { formatDate } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import { BookingStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/feedback';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import type {
  CheckoutBookingType,
  FlightBookingRecord,
  HotelBookingRecord,
} from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

export default async function CheckoutConfirmationPage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;

  if (type !== 'flight' && type !== 'hotel') {
    notFound();
  }
  const bookingType: CheckoutBookingType = type;

  const user = await getSession();
  if (!user) {
    redirect(loginHref(ROUTES.checkoutConfirmation(bookingType, id)));
  }

  const endpoint =
    bookingType === 'flight'
      ? `/api/flight-bookings/${id}`
      : `/api/hotel-bookings/${id}`;

  let booking: FlightBookingRecord | HotelBookingRecord;
  try {
    booking = await serverFetch<FlightBookingRecord | HotelBookingRecord>(
      endpoint,
    );
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(loginHref(ROUTES.checkoutConfirmation(bookingType, id)));
      }
      if (err.status === 403) redirect(ROUTES.forbidden);
      if (err.status === 404) notFound();
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Could not load confirmation details." />;
  }

  const flight =
    bookingType === 'flight' ? (booking as FlightBookingRecord) : null;
  const hotel =
    bookingType === 'hotel' ? (booking as HotelBookingRecord) : null;
  const detailHref =
    bookingType === 'flight'
      ? ROUTES.flightBookingDetail(booking._id)
      : ROUTES.hotelBookingDetail(booking._id);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card className="space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-foreground">
            {bookingType === 'flight'
              ? 'Flight Booking Confirmed!'
              : 'Hotel Reservation Confirmed!'}
          </h1>
          <p className="text-sm text-muted">
            Your payment has been verified and your booking is locked in.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-lg border border-border bg-surface-muted/60 px-4 py-2.5">
          <span className="text-xs uppercase tracking-wider text-muted">
            Booking Reference
          </span>
          <span className="font-mono text-lg font-bold text-primary">
            {booking.bookingReference || booking._id}
          </span>
          <BookingStatusBadge status={booking.status} />
        </div>
      </Card>

      <Card className="space-y-4 text-sm">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          {bookingType === 'flight' ? (
            <Plane className="h-5 w-5 text-primary" />
          ) : (
            <Hotel className="h-5 w-5 text-primary" />
          )}
          <h2 className="text-base font-semibold">Reservation Summary</h2>
        </div>

        {flight && (
          <div className="space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Airline &amp; Flight</span>
              <span className="font-medium">
                {flight.airlineName || 'Airline'} {flight.flightNumber} (
                {flight.cabinClass})
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Route</span>
              <span className="font-medium">
                {flight.departureAirport} &rarr; {flight.arrivalAirport} (
                {flight.tripType === 'ROUND_TRIP' ? 'Round Trip' : 'One Way'})
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Departure</span>
              <span className="font-medium">
                <LocalDateTime
                  utc={flight.departureTime}
                  zone={flight.departureTimeZone || 'UTC'}
                />
              </span>
            </div>
            {flight.returnDepartureTime && (
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted">Return Departure</span>
                <span className="font-medium">
                  <LocalDateTime
                    utc={flight.returnDepartureTime}
                    zone={flight.arrivalTimeZone || 'UTC'}
                  />
                </span>
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Passengers</span>
              <span className="font-medium">
                {flight.passengers
                  .map((p) => `${p.firstName} ${p.lastName}`)
                  .join(', ')}
              </span>
            </div>
          </div>
        )}

        {hotel && (
          <div className="space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Hotel</span>
              <span className="font-medium">
                {hotel.hotelName || 'Hotel'}
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Stay Dates</span>
              <span className="font-medium">
                {formatDate(hotel.checkIn)} &rarr; {formatDate(hotel.checkOut)}{' '}
                ({hotel.nights} {hotel.nights === 1 ? 'night' : 'nights'})
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-muted">Rooms</span>
              <span className="font-medium">
                {hotel.rooms
                  .map((r) => `Room ${r.roomNumber || ''} (${r.type || 'Standard'})`)
                  .join(', ')}
              </span>
            </div>
          </div>
        )}

        <div className="flex justify-between border-t border-border pt-3 text-base font-semibold">
          <span>Total Paid</span>
          <Money amount={booking.totalAmount} currency={booking.currency} />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {bookingType === 'flight' &&
          (booking.status === 'CONFIRMED' ||
            booking.status === 'COMPLETED') && (
            <a
              href={`/api/flight-bookings/${booking._id}/e-ticket`}
              download
            >
              <Button variant="primary">
                <Download className="h-4 w-4" />
                <span>Download E-Ticket (PDF)</span>
              </Button>
            </a>
          )}
        <Link href={detailHref}>
          <Button variant={bookingType === 'flight' ? 'secondary' : 'primary'}>
            View Booking Details
          </Button>
        </Link>
        <Link href={`${ROUTES.bookings}?tab=${bookingType === 'flight' ? 'flights' : 'hotels'}`}>
          <Button variant="ghost">My Bookings</Button>
        </Link>
      </div>
    </div>
  );
}