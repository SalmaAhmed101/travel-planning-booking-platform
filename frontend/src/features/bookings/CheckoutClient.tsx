'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import {
  AlertCircle,
  Clock,
  CreditCard,
  Hotel,
  Plane,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { useToast } from '@/components/ui/toast';
import type {
  BookingPoliciesResponse,
  CheckoutBookingType,
  CreatePaymentResponse,
  FlightBookingRecord,
  HotelBookingRecord,
} from './types';

const publishableKey =
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

function computeRemainingSeconds(expiresAt?: string | null): number {
  if (!expiresAt) return 0;
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return Math.max(0, diff);
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface StripePaymentFormProps {
  bookingType: CheckoutBookingType;
  bookingId: string;
  amount: number;
  currency: string;
  disabled: boolean;
  onPaymentConfirmed: () => void;
  onPaymentFailed: (message: string) => void;
}

function StripePaymentForm({
  bookingType,
  bookingId,
  amount,
  currency,
  disabled,
  onPaymentConfirmed,
  onPaymentFailed,
}: StripePaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [polling, setPolling] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const pollUntilConfirmed = useCallback(async () => {
    setPolling(true);
    const endpoint =
      bookingType === 'flight'
        ? `/api/flight-bookings/${bookingId}`
        : `/api/hotel-bookings/${bookingId}`;

    const deadline = Date.now() + 25_000;
    while (Date.now() < deadline) {
      try {
        const latest = await apiFetch<{ status: string }>(endpoint);
        if (latest.status === 'CONFIRMED') {
          onPaymentConfirmed();
          return;
        }
        if (latest.status === 'EXPIRED' || latest.status === 'CANCELLED') {
          setPolling(false);
          onPaymentFailed(
            'Your hold expired before confirmation completed. Any captured charge will be refunded automatically.',
          );
          return;
        }
      } catch {
        // transient error — keep polling until deadline
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    setPolling(false);
    setLocalError(
      'Payment submitted! Confirmation is still being verified by Stripe. Please check My Bookings in a moment.',
    );
  }, [bookingId, bookingType, onPaymentConfirmed, onPaymentFailed]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || disabled || submitting || polling) return;

    setLocalError(null);
    setSubmitting(true);

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
      confirmParams: {
        return_url: `${window.location.origin}${ROUTES.checkoutConfirmation(
          bookingType,
          bookingId,
        )}`,
      },
    });

    if (error) {
      const msg =
        error.message || 'Card payment failed. Please check your details and retry.';
      setLocalError(msg);
      setSubmitting(false);
      onPaymentFailed(msg);
      return;
    }

    setSubmitting(false);
    if (
      paymentIntent?.status === 'succeeded' ||
      paymentIntent?.status === 'processing'
    ) {
      await pollUntilConfirmed();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-lg border border-border bg-background p-4">
        <PaymentElement />
      </div>

      {localError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      {polling ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm font-medium text-primary">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Verifying payment confirmation with Stripe webhook...</span>
        </div>
      ) : (
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={submitting}
          disabled={!stripe || !elements || disabled}
        >
          <CreditCard className="h-4 w-4" />
          <span>
            Pay <Money amount={amount} currency={currency} />
          </span>
        </Button>
      )}
    </form>
  );
}

export interface CheckoutClientProps {
  bookingType: CheckoutBookingType;
  booking: FlightBookingRecord | HotelBookingRecord;
  policyInfo: BookingPoliciesResponse;
}

export function CheckoutClient({
  bookingType,
  booking,
  policyInfo,
}: CheckoutClientProps) {
  const router = useRouter();
  const toast = useToast();

  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    booking.status === 'EXPIRED'
      ? 0
      : computeRemainingSeconds(booking.holdExpiresAt),
  );
  const [checked, setChecked] = useState<boolean>(
    Boolean(policyInfo.policiesAccepted),
  );
  const [accepted, setAccepted] = useState<boolean>(
    Boolean(policyInfo.policiesAccepted),
  );
  const [acceptedAt, setAcceptedAt] = useState<string | null>(
    policyInfo.policiesAcceptedAt,
  );
  const [paymentData, setPaymentData] = useState<CreatePaymentResponse | null>(
    null,
  );
  const [preparing, setPreparing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [failedMsg, setFailedMsg] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const isExpired =
    booking.status === 'EXPIRED' ||
    (Boolean(booking.holdExpiresAt) && secondsLeft <= 0);

  useEffect(() => {
    if (!booking.holdExpiresAt || booking.status !== 'PENDING_PAYMENT') {
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft(computeRemainingSeconds(booking.holdExpiresAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [booking.holdExpiresAt, booking.status]);

  const searchAgainHref = useMemo(() => {
    if (bookingType === 'flight') {
      const fb = booking as FlightBookingRecord;
      return fb.flightId ? ROUTES.flightDetail(fb.flightId) : ROUTES.flights;
    }
    const hb = booking as HotelBookingRecord;
    return hb.hotelId ? ROUTES.hotelDetail(hb.hotelId) : ROUTES.hotels;
  }, [booking, bookingType]);

  const handleAcceptAndInitPayment = async () => {
    if (!checked || isExpired) return;
    setErrorBanner(null);
    setFailedMsg(null);
    setPreparing(true);

    try {
      if (!accepted) {
        const res = await apiFetch<{
          policiesAccepted: boolean;
          policiesAcceptedAt: string;
        }>(`/api/bookings/${bookingType}/${booking._id}/accept-policies`, {
          method: 'POST',
          json: { accepted: true },
        });
        setAccepted(res.policiesAccepted);
        setAcceptedAt(res.policiesAcceptedAt);
      }

      const payment = await apiFetch<CreatePaymentResponse>('/api/payments', {
        method: 'POST',
        json: {
          bookingType: bookingType === 'flight' ? 'FLIGHT' : 'HOTEL',
          bookingId: booking._id,
        },
      });
      setPaymentData(payment);
      toast.success('Policies accepted. Complete payment below.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not prepare payment. Please try again.';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setPreparing(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!paymentData || isExpired) return;
    setRetrying(true);
    setErrorBanner(null);
    setFailedMsg(null);

    try {
      const retried = await apiFetch<CreatePaymentResponse>(
        `/api/payments/${paymentData.paymentId}/retry`,
        { method: 'POST' },
      );
      setPaymentData(retried);
      toast.success('New payment attempt ready.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not start a retry. Please try again.';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setRetrying(false);
    }
  };

  const handleConfirmed = useCallback(() => {
    toast.success('Booking confirmed!');
    router.push(ROUTES.checkoutConfirmation(bookingType, booking._id));
  }, [booking._id, bookingType, router, toast]);

  const handleFailed = useCallback(
    (msg: string) => {
      setFailedMsg(msg);
      toast.error(msg);
    },
    [toast],
  );

  // Hold expired screen with URL hand-off back to M3/M4
  if (isExpired) {
    return (
      <Card className="mx-auto max-w-xl space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-foreground">
          Your 10-minute hold has expired
        </h1>
        <p className="text-sm text-muted">
          The temporary inventory lock for this {bookingType} booking timed out
          and has been released. Start a new search to check current
          availability.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href={searchAgainHref}>
            <Button variant="primary">Search again</Button>
          </Link>
          <Link href={ROUTES.bookings}>
            <Button variant="secondary">Go to My Bookings</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const flight =
    bookingType === 'flight' ? (booking as FlightBookingRecord) : null;
  const hotel =
    bookingType === 'hotel' ? (booking as HotelBookingRecord) : null;
  const policy = policyInfo.policies;

  return (
    <div className="space-y-6">
      {/* Header + 10-min Hold Countdown */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-foreground">
              {bookingType === 'flight' ? 'Flight Checkout' : 'Hotel Checkout'}
            </h1>
            <BookingStatusBadge status={booking.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            Review your booking summary, accept the provider policies, and pay
            securely via Stripe.
          </p>
        </div>

        {booking.holdExpiresAt && (
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold ${
              secondsLeft <= 120
                ? 'border-danger/30 bg-danger/10 text-danger'
                : 'border-warning/30 bg-warning/10 text-warning'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>Hold expires in {formatCountdown(secondsLeft)}</span>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: Booking Summary */}
        <div className="space-y-5 lg:col-span-3">
          <Card className="space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              {bookingType === 'flight' ? (
                <Plane className="h-5 w-5 text-primary" />
              ) : (
                <Hotel className="h-5 w-5 text-primary" />
              )}
              <h2 className="text-base font-semibold">Booking Summary</h2>
            </div>

            {flight && (
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">
                      {flight.airlineName || 'Airline'} &middot;{' '}
                      {flight.flightNumber || 'Flight'}
                    </p>
                    <p className="text-xs text-muted">
                      {flight.cabinClass} &middot;{' '}
                      {flight.tripType === 'ROUND_TRIP'
                        ? 'Round Trip'
                        : 'One Way'}
                    </p>
                  </div>
                  <Badge variant="primary">
                    {flight.departureAirport} &rarr; {flight.arrivalAirport}
                  </Badge>
                </div>

                {/* Outbound segment */}
                <div className="rounded-lg border border-border bg-surface-muted/50 p-3.5">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                    Outbound Segment
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-xs text-muted">Departure</span>
                      <p className="font-medium">
                        {flight.departureAirport} &middot;{' '}
                        <LocalDateTime
                          utc={flight.departureTime}
                          zone={flight.departureTimeZone || 'UTC'}
                        />
                      </p>
                    </div>
                    {flight.arrivalTime && (
                      <div>
                        <span className="text-xs text-muted">Arrival</span>
                        <p className="font-medium">
                          {flight.arrivalAirport} &middot;{' '}
                          <LocalDateTime
                            utc={flight.arrivalTime}
                            zone={flight.arrivalTimeZone || 'UTC'}
                          />
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Return segment (FLT-12 round trip) */}
                {(flight.tripType === 'ROUND_TRIP' ||
                  flight.returnDepartureTime) && (
                  <div className="rounded-lg border border-border bg-surface-muted/50 p-3.5">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                      Return Segment
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {flight.returnDepartureTime && (
                        <div>
                          <span className="text-xs text-muted">
                            Return Departure
                          </span>
                          <p className="font-medium">
                            {flight.arrivalAirport} &middot;{' '}
                            <LocalDateTime
                              utc={flight.returnDepartureTime}
                              zone={flight.arrivalTimeZone || 'UTC'}
                            />
                          </p>
                        </div>
                      )}
                      {flight.returnArrivalTime && (
                        <div>
                          <span className="text-xs text-muted">
                            Return Arrival
                          </span>
                          <p className="font-medium">
                            {flight.departureAirport} &middot;{' '}
                            <LocalDateTime
                              utc={flight.returnArrivalTime}
                              zone={flight.departureTimeZone || 'UTC'}
                            />
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Passengers */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Passengers ({flight.passengers.length})
                  </p>
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {flight.passengers.map((p, idx) => (
                      <li
                        key={`${p.firstName}-${p.lastName}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                      >
                        <span className="font-medium">
                          {p.firstName} {p.lastName}{' '}
                          <span className="text-xs text-muted">({p.type})</span>
                        </span>
                        <span className="text-xs text-muted">
                          Extra bags: {p.extraBags || 0}
                          {p.extraWeightKg ? ` (${p.extraWeightKg} kg)` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Price breakdown */}
                <div className="space-y-1.5 border-t border-border pt-3">
                  <div className="flex justify-between text-muted">
                    <span>Base fare</span>
                    <Money
                      amount={flight.basePrice}
                      currency={flight.currency}
                    />
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>Extra baggage fee</span>
                    <Money
                      amount={flight.baggageFee}
                      currency={flight.currency}
                    />
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                    <span>Total due</span>
                    <Money
                      amount={flight.totalAmount}
                      currency={flight.currency}
                    />
                  </div>
                </div>
              </div>
            )}

            {hotel && (
              <div className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">
                      {hotel.hotelName || 'Hotel Reservation'}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDate(hotel.checkIn)} &rarr;{' '}
                      {formatDate(hotel.checkOut)} ({hotel.nights}{' '}
                      {hotel.nights === 1 ? 'night' : 'nights'})
                    </p>
                  </div>
                  <Badge variant="primary">
                    {hotel.rooms.length}{' '}
                    {hotel.rooms.length === 1 ? 'Room' : 'Rooms'}
                  </Badge>
                </div>

                <ul className="divide-y divide-border rounded-lg border border-border">
                  {hotel.rooms.map((room, idx) => (
                    <li
                      key={`${room.roomId}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          Room {room.roomNumber || idx + 1}{' '}
                          {room.type ? `— ${room.type}` : ''}
                        </p>
                        <p className="text-xs text-muted">
                          {room.adults ?? 1} adult(s)
                          {room.childrenAges?.length
                            ? `, ${room.childrenAges.length} child(ren)`
                            : ''}{' '}
                          &middot;{' '}
                          <Money
                            amount={room.pricePerNight}
                            currency={hotel.currency}
                          />{' '}
                          / night &times; {room.nights}
                        </p>
                      </div>
                      <Money amount={room.subtotal} currency={hotel.currency} />
                    </li>
                  ))}
                </ul>

                <div className="flex justify-between border-t border-border pt-3 text-base font-semibold text-foreground">
                  <span>Total due</span>
                  <Money amount={hotel.totalAmount} currency={hotel.currency} />
                </div>
              </div>
            )}
          </Card>

          {/* Provider Policies (PAY-02) */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h2 className="text-base font-semibold">Provider Policies</h2>
            </div>

            {bookingType === 'flight' && policy?.baggagePolicy && (
              <div className="rounded-lg bg-surface-muted/60 p-3 text-sm">
                <p className="font-medium text-foreground">
                  Extra-Baggage Rules
                </p>
                <p className="mt-1 text-muted">
                  Fee per extra bag:{' '}
                  <Money
                    amount={policy.baggagePolicy.extraBagFee}
                    currency={policy.baggagePolicy.currency}
                  />{' '}
                  &middot; Max extra bags per passenger:{' '}
                  <strong>{policy.baggagePolicy.maxExtraBags}</strong>
                </p>
                {policy.baggagePolicy.notes && (
                  <p className="mt-1 text-xs text-muted">
                    {policy.baggagePolicy.notes}
                  </p>
                )}
              </div>
            )}

            {bookingType === 'hotel' && (
              <div className="rounded-lg bg-surface-muted/60 p-3 text-sm">
                <p className="font-medium text-foreground">
                  Check-in &amp; Check-out Times
                </p>
                <p className="mt-1 text-muted">
                  Check-in: <strong>{policy?.checkInTime || '15:00'}</strong>{' '}
                  &middot; Check-out:{' '}
                  <strong>{policy?.checkOutTime || '11:00'}</strong>
                </p>
                {policy?.hotelNotes && (
                  <p className="mt-1 text-xs text-muted">{policy.hotelNotes}</p>
                )}
              </div>
            )}

            <div className="space-y-2 text-sm">
              <p className="font-medium text-foreground">
                Cancellation &amp; Refund Tiers
              </p>
              {policy?.cancellationTiers?.length ? (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {policy.cancellationTiers.map((tier) => (
                    <li
                      key={tier.minDaysBefore}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                    >
                      <span className="text-foreground">
                        {tier.minDaysBefore}+ days before{' '}
                        {bookingType === 'flight' ? 'departure' : 'check-in'}
                        {tier.description ? ` — ${tier.description}` : ''}
                      </span>
                      <Badge
                        variant={
                          tier.refundPercentage >= 100
                            ? 'success'
                            : tier.refundPercentage > 0
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {tier.refundPercentage}% refund
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">
                  No refundable cancellation tiers configured (0% refund on
                  cancellation).
                </p>
              )}
              {policy?.cancellationNotes && (
                <p className="text-xs text-muted">{policy.cancellationNotes}</p>
              )}
            </div>

            <div className="border-t border-border pt-3">
              <Checkbox
                id="accept-policies"
                checked={checked}
                disabled={accepted}
                onChange={(e) => setChecked(e.target.checked)}
                label="I have read and accept the provider's cancellation and booking policies."
              />
              {acceptedAt && (
                <p className="mt-1.5 text-xs text-success">
                  Policies accepted at {formatDate(acceptedAt, 'MMM d, yyyy HH:mm')}
                </p>
              )}
            </div>
          </Card>
        </div>

        {/* Right: Payment Panel */}
        <div className="lg:col-span-2">
          <Card className="space-y-4 lg:sticky lg:top-6">
            <h2 className="text-base font-semibold text-foreground">
              Secure Payment
            </h2>
            <p className="text-xs text-muted">
              Processed securely in Stripe Test Mode. Card details never touch
              our servers.
            </p>

            {errorBanner && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorBanner}</span>
              </div>
            )}

            {!paymentData ? (
              <div className="space-y-3">
                <Button
                  size="lg"
                  className="w-full"
                  disabled={!checked || isExpired}
                  loading={preparing}
                  onClick={handleAcceptAndInitPayment}
                >
                  {accepted
                    ? 'Continue to Payment'
                    : 'Accept Policies & Continue to Payment'}
                </Button>
                {!checked && (
                  <p className="text-center text-xs text-muted">
                    Check the policy acceptance box on the left to unlock
                    payment.
                  </p>
                )}
              </div>
            ) : !stripePromise ? (
              <div
                role="alert"
                className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
              >
                Missing <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> in{' '}
                <code>frontend/.env.local</code>.
              </div>
            ) : paymentData.clientSecret ? (
              <div className="space-y-4">
                <Elements
                  key={paymentData.clientSecret}
                  stripe={stripePromise}
                  options={{ clientSecret: paymentData.clientSecret }}
                >
                  <StripePaymentForm
                    bookingType={bookingType}
                    bookingId={booking._id}
                    amount={paymentData.amount}
                    currency={paymentData.currency}
                    disabled={isExpired}
                    onPaymentConfirmed={handleConfirmed}
                    onPaymentFailed={handleFailed}
                  />
                </Elements>

                {failedMsg && (
                  <div className="border-t border-border pt-3">
                    <Button
                      variant="secondary"
                      className="w-full"
                      loading={retrying}
                      onClick={handleRetryPayment}
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>Retry with a new payment attempt</span>
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}