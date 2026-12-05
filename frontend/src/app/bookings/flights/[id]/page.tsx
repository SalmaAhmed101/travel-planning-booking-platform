import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CreditCard, Plane, Receipt } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { formatDate } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/feedback';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { BookingActionsClient } from '@/features/bookings/BookingActionsClient';
import {
  extractRefundId,
  type FlightBookingRecord,
  type PaymentRecord,
  type RefundPreviewResponse,
  type RefundRecord,
} from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

export default async function FlightBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const user = await getSession();
  if (!user) {
    redirect(loginHref(ROUTES.flightBookingDetail(id)));
  }

  let booking: FlightBookingRecord;
  try {
    booking = await serverFetch<FlightBookingRecord>(
      `/api/flight-bookings/${id}`,
    );
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(loginHref(ROUTES.flightBookingDetail(id)));
      }
      if (err.status === 403) redirect(ROUTES.forbidden);
      if (err.status === 404) notFound();
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Could not load flight booking details." />;
  }

  const refundId = extractRefundId(booking.refundId);

  const [payment, refund, refundPreview] = await Promise.all([
    booking.paymentId
      ? serverFetch<PaymentRecord>(`/api/payments/${booking.paymentId}`).catch(
          () => null,
        )
      : Promise.resolve(null),
    refundId
      ? serverFetch<RefundRecord>(`/api/refunds/${refundId}`).catch(() =>
          typeof booking.refundId === 'object' ? booking.refundId : null,
        )
      : Promise.resolve(null),
    booking.status === 'CONFIRMED'
      ? serverFetch<RefundPreviewResponse>(
          `/api/flight-bookings/${id}/refund-preview`,
        ).catch(() => null)
      : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={`${ROUTES.bookings}?tab=flights`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Flight Bookings</span>
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold text-foreground">
                Flight Booking{' '}
                <span className="font-mono text-primary">
                  {booking.bookingReference || ''}
                </span>
              </h1>
              <BookingStatusBadge status={booking.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {booking.airlineName || 'Airline'} {booking.flightNumber} &middot;{' '}
              {booking.cabinClass} &middot;{' '}
              {booking.tripType === 'ROUND_TRIP' ? 'Round Trip' : 'One Way'}
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs text-muted">Total Fare</span>
            <p className="text-xl font-semibold text-foreground">
              <Money amount={booking.totalAmount} currency={booking.currency} />
            </p>
          </div>
        </div>
      </div>

      {/* Flight Segments */}
      <Card className="space-y-4 text-sm">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Plane className="h-5 w-5 text-primary" />
          <h2 className="text-base font-semibold">Flight Itinerary</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-surface-muted/50 p-4 space-y-1">
            <p className="text-xs font-semibold uppercase text-muted">
              Outbound: {booking.departureAirport} &rarr;{' '}
              {booking.arrivalAirport}
            </p>
            <p>
              <span className="text-muted">Departure: </span>
              <LocalDateTime
                utc={booking.departureTime}
                zone={booking.departureTimeZone || 'UTC'}
              />
            </p>
            {booking.arrivalTime && (
              <p>
                <span className="text-muted">Arrival: </span>
                <LocalDateTime
                  utc={booking.arrivalTime}
                  zone={booking.arrivalTimeZone || 'UTC'}
                />
              </p>
            )}
          </div>

          {(booking.tripType === 'ROUND_TRIP' ||
            booking.returnDepartureTime) && (
            <div className="rounded-lg border border-border bg-surface-muted/50 p-4 space-y-1">
              <p className="text-xs font-semibold uppercase text-muted">
                Return: {booking.arrivalAirport} &rarr;{' '}
                {booking.departureAirport}
              </p>
              {booking.returnDepartureTime && (
                <p>
                  <span className="text-muted">Departure: </span>
                  <LocalDateTime
                    utc={booking.returnDepartureTime}
                    zone={booking.arrivalTimeZone || 'UTC'}
                  />
                </p>
              )}
              {booking.returnArrivalTime && (
                <p>
                  <span className="text-muted">Arrival: </span>
                  <LocalDateTime
                    utc={booking.returnArrivalTime}
                    zone={booking.departureTimeZone || 'UTC'}
                  />
                </p>
              )}
            </div>
          )}
        </div>

        {/* Passengers */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Passengers ({booking.passengers.length})
          </h3>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {booking.passengers.map((p, idx) => (
              <li
                key={`${p.firstName}-${p.lastName}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <div>
                  <span className="font-medium text-foreground">
                    {p.firstName} {p.lastName}
                  </span>{' '}
                  <Badge variant="neutral">{p.type}</Badge>
                  {p.passportNumber && (
                    <span className="ml-2 text-xs text-muted">
                      Passport/ID: {p.passportNumber}
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted">
                  Extra bags: {p.extraBags || 0}
                  {p.extraWeightKg ? ` (${p.extraWeightKg} kg)` : ''}
                  {p.seatNumber ? ` · Seat ${p.seatNumber}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Fare Breakdown */}
        <div className="space-y-1 border-t border-border pt-3">
          <div className="flex justify-between text-muted">
            <span>Base Fare</span>
            <Money amount={booking.basePrice} currency={booking.currency} />
          </div>
          <div className="flex justify-between text-muted">
            <span>Extra Baggage Fee</span>
            <Money amount={booking.baggageFee} currency={booking.currency} />
          </div>
          <div className="flex justify-between font-semibold text-foreground pt-1">
            <span>Total</span>
            <Money amount={booking.totalAmount} currency={booking.currency} />
          </div>
        </div>
      </Card>

      {/* Payment & Refund Status (PAY-01 / PAY-03) */}
      <div className="grid gap-4 md:grid-cols-2">
        {payment && (
          <Card className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CreditCard className="h-4 w-4 text-primary" />
                Payment Status
              </span>
              <Badge
                variant={
                  payment.status === 'SUCCEEDED'
                    ? 'success'
                    : payment.status === 'FAILED'
                      ? 'danger'
                      : 'warning'
                }
              >
                {payment.status}
              </Badge>
            </div>
            <p className="text-muted">
              Amount: <Money amount={payment.amount} currency={payment.currency} />
            </p>
            {payment.paidAt && (
              <p className="text-xs text-muted">
                Paid on {formatDate(payment.paidAt, 'MMM d, yyyy HH:mm')}
              </p>
            )}
          </Card>
        )}

        {refund && (
          <Card className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Receipt className="h-4 w-4 text-primary" />
                Refund Status
              </span>
              <Badge
                variant={
                  refund.status === 'REFUNDED'
                    ? 'success'
                    : refund.status === 'FAILED'
                      ? 'danger'
                      : 'warning'
                }
              >
                {refund.status}
              </Badge>
            </div>
            <p className="text-muted">
              Refunded Amount:{' '}
              <strong className="text-foreground">
                <Money amount={refund.amount} currency={refund.currency} />
              </strong>{' '}
              ({refund.refundPercentage}%)
            </p>
            {refund.processedAt && (
              <p className="text-xs text-muted">
                Processed {formatDate(refund.processedAt, 'MMM d, yyyy HH:mm')}
              </p>
            )}
            {refund.failureReason && (
              <p className="text-xs text-danger">{refund.failureReason}</p>
            )}
          </Card>
        )}
      </div>

      {/* Actions & Cancellation */}
      <BookingActionsClient
        bookingType="flight"
        bookingId={booking._id}
        status={booking.status}
        initialPreview={refundPreview}
      />
    </div>
  );
}