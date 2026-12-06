import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CreditCard, Hotel, Receipt } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { formatDate } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/feedback';
import { Money } from '@/components/ui/Money';
import { BookingActionsClient } from '@/features/bookings/BookingActionsClient';
import {
  extractRefundId,
  type HotelBookingRecord,
  type PaymentRecord,
  type RefundPreviewResponse,
  type RefundRecord,
} from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

export default async function HotelBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const user = await getSession();
  if (!user) {
    redirect(loginHref(ROUTES.hotelBookingDetail(id)));
  }

  let booking: HotelBookingRecord;
  try {
    booking = await serverFetch<HotelBookingRecord>(`/api/hotel-bookings/${id}`);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(loginHref(ROUTES.hotelBookingDetail(id)));
      }
      if (err.status === 403) redirect(ROUTES.forbidden);
      if (err.status === 404) notFound();
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Could not load hotel reservation details." />;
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
          `/api/hotel-bookings/${id}/refund-preview`,
        ).catch(() => null)
      : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={`${ROUTES.bookings}?tab=hotels`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Hotel Reservations</span>
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold text-foreground">
                Hotel Reservation{' '}
                <span className="font-mono text-primary">
                  {booking.bookingReference || ''}
                </span>
              </h1>
              <BookingStatusBadge status={booking.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {booking.hotelName || 'Hotel'} &middot;{' '}
              {formatDate(booking.checkIn)} &rarr; {formatDate(booking.checkOut)}{' '}
              ({booking.nights} {booking.nights === 1 ? 'night' : 'nights'})
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs text-muted">Total Stay</span>
            <p className="text-xl font-semibold text-foreground">
              <Money amount={booking.totalAmount} currency={booking.currency} />
            </p>
          </div>
        </div>
      </div>

      {/* Rooms & Stay Summary */}
      <Card className="space-y-4 text-sm">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Hotel className="h-5 w-5 text-primary" />
          <h2 className="text-base font-semibold">
            Rooms ({booking.rooms.length})
          </h2>
        </div>

        <ul className="divide-y divide-border rounded-lg border border-border">
          {booking.rooms.map((room, idx) => (
            <li
              key={`${room.roomId}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
            >
              <div>
                <p className="font-medium text-foreground">
                  Room {room.roomNumber || idx + 1}
                  {room.type ? ` — ${room.type}` : ''}
                </p>
                <p className="text-xs text-muted">
                  {room.adults ?? 1} adult(s)
                  {room.childrenAges?.length
                    ? `, ${room.childrenAges.length} child(ren)`
                    : ''}{' '}
                  &middot;{' '}
                  <Money
                    amount={room.pricePerNight}
                    currency={booking.currency}
                  />{' '}
                  / night &times; {room.nights}
                </p>
              </div>
              <Money amount={room.subtotal} currency={booking.currency} />
            </li>
          ))}
        </ul>

        <div className="flex justify-between border-t border-border pt-3 text-base font-semibold">
          <span>Total</span>
          <Money amount={booking.totalAmount} currency={booking.currency} />
        </div>
      </Card>

      {/* Payment & Refund Status */}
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

      {/* Actions, Review Hand-Off (M7) & Cancellation */}
      <BookingActionsClient
        bookingType="hotel"
        bookingId={booking._id}
        status={booking.status}
        initialPreview={refundPreview}
      />
    </div>
  );
}