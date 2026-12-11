'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
  ArrowLeft,
  Calendar,
  CreditCard,
  Plane,
  Search,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState, Loading } from '@/components/ui/feedback';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import type { FlightBookingRecord } from './types';

const publishableKey =
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

interface SearchFlightOption {
  id: string;
  flightNumber: string;
  departureTime: string;
  arrivalTime: string;
  airline: { name: string; code: string };
  departureAirport: { iataCode: string; timeZone: string };
  arrivalAirport: { iataCode: string; timeZone: string };
  cabins: {
    id: string;
    cabinClass: string;
    availableSeats: number;
    price: number;
    currency: string;
  }[];
}

interface ChangePreview {
  bookingId: string;
  newFlightId: string;
  newFlightNumber: string;
  newAirlineName: string;
  newDepartureTime: string;
  newArrivalTime: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTimeZone: string;
  arrivalTimeZone: string;
  cabinClass: string;
  currentTotalAmount: number;
  newTotalAmount: number;
  fareDifference: number;
  currency: string;
  action: 'PAY_DIFFERENCE' | 'REFUND_DIFFERENCE' | 'EVEN_EXCHANGE';
}

interface ChangeResponse {
  status: 'PAYMENT_REQUIRED' | 'CHANGED';
  fareDifference: number;
  currency: string;
  stripePaymentIntentId?: string;
  clientSecret?: string | null;
}

function FareDifferenceStripeForm({
  bookingId,
  newFlightId,
  stripePaymentIntentId,
  amount,
  currency,
  onSuccess,
}: {
  bookingId: string;
  newFlightId: string;
  stripePaymentIntentId: string;
  amount: number;
  currency: string;
  onSuccess: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    setErrMsg(null);

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: 'if_required',
      confirmParams: {
        return_url: `${window.location.origin}${ROUTES.flightBookingDetail(bookingId)}`,
      },
    });

    if (error) {
      const msg = error.message || 'Fare difference payment failed.';
      setErrMsg(msg);
      toast.error(msg);
      setSubmitting(false);
      return;
    }

    if (paymentIntent?.status === 'succeeded') {
      try {
        await apiFetch<ChangeResponse>(
          `/api/flight-bookings/${bookingId}/change-flight`,
          {
            method: 'PATCH',
            json: {
              newFlightId,
              confirmPaymentIntentId: stripePaymentIntentId,
            },
          },
        );
        onSuccess();
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Could not finalize flight change.';
        setErrMsg(msg);
        toast.error(msg);
      }
    }
    setSubmitting(false);
  };

  return (
    <form onSubmit={handlePay} className="space-y-4">
      <div className="rounded-lg border border-border bg-background p-4">
        <PaymentElement />
      </div>
      {errMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={submitting}
        disabled={!stripe || !elements}
      >
        <CreditCard className="h-4 w-4" />
        <span>
          Pay Fare Difference (<Money amount={amount} currency={currency} />) &amp;
          Confirm Change
        </span>
      </Button>
    </form>
  );
}

export function ChangeFlightClient({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();

  const [booking, setBooking] = useState<FlightBookingRecord | null>(null);
  const [loadingBooking, setLoadingBooking] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [newDate, setNewDate] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchDone, setSearchDone] = useState(false);
  const [options, setOptions] = useState<SearchFlightOption[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [preview, setPreview] = useState<ChangePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [changing, setChanging] = useState(false);
  const [paymentStep, setPaymentStep] = useState<{
    clientSecret: string;
    stripePaymentIntentId: string;
    amount: number;
    currency: string;
    newFlightId: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<FlightBookingRecord>(`/api/flight-bookings/${bookingId}`)
      .then((b) => {
        if (!active) return;
        setBooking(b);
        const tomorrow = new Date(Date.now() + 86_400_000)
          .toISOString()
          .slice(0, 10);
        setNewDate(tomorrow);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'Could not load flight booking.',
        );
      })
      .finally(() => {
        if (active) setLoadingBooking(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

  const passengerCounts = useMemo(() => {
    if (!booking) return { adults: 1, children: 0, infants: 0 };
    const adults = Math.max(
      1,
      booking.passengers.filter((p) => p.type === 'ADULT').length,
    );
    const children = booking.passengers.filter((p) => p.type === 'CHILD').length;
    const infants = booking.passengers.filter((p) => p.type === 'INFANT').length;
    return { adults, children, infants };
  }, [booking]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || !newDate) return;

    setSearching(true);
    setSearchError(null);
    setPreview(null);
    setPaymentStep(null);

    try {
      const qs = new URLSearchParams({
        origin: booking.departureAirport || '',
        destination: booking.arrivalAirport || '',
        departureDate: newDate,
        adults: String(passengerCounts.adults),
        children: String(passengerCounts.children),
        infants: String(passengerCounts.infants),
        cabinClass: booking.cabinClass,
      });
      const res = await apiFetch<{ data: SearchFlightOption[] }>(
        `/api/flights/search?${qs.toString()}`,
      );
      const filtered = (res.data || []).filter(
        (f) => f.id !== booking.flightId,
      );
      setOptions(filtered);
      setSearchDone(true);
    } catch (err) {
      setSearchError(
        err instanceof ApiError
          ? err.message
          : 'Could not search replacement flights.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSelectOption = async (flightId: string) => {
    setPreviewLoading(true);
    setPaymentStep(null);
    try {
      const res = await apiFetch<ChangePreview>(
        `/api/flight-bookings/${bookingId}/change-flight/preview?newFlightId=${encodeURIComponent(flightId)}`,
      );
      setPreview(res);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Could not preview fare difference.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmChange = async () => {
    if (!preview) return;

    if (preview.fareDifference <= 0) {
      const detail =
        preview.fareDifference < 0
          ? `You will receive a refund of ${formatMoney(Math.abs(preview.fareDifference), preview.currency)} to your original payment method.`
          : 'There is no fare difference for this change.';
      const ok = await confirm({
        title: 'Confirm Flight Change?',
        message: `Switch to ${preview.newAirlineName} ${preview.newFlightNumber}? ${detail}`,
        confirmLabel: 'Confirm Change',
      });
      if (!ok) return;
    }

    setChanging(true);
    try {
      const res = await apiFetch<ChangeResponse>(
        `/api/flight-bookings/${bookingId}/change-flight`,
        {
          method: 'PATCH',
          json: { newFlightId: preview.newFlightId },
        },
      );

      if (
        res.status === 'PAYMENT_REQUIRED' &&
        res.clientSecret &&
        res.stripePaymentIntentId
      ) {
        setPaymentStep({
          clientSecret: res.clientSecret,
          stripePaymentIntentId: res.stripePaymentIntentId,
          amount: res.fareDifference,
          currency: res.currency,
          newFlightId: preview.newFlightId,
        });
        toast.success('Complete the fare difference payment below.');
      } else if (res.status === 'CHANGED') {
        toast.success('Flight changed successfully!');
        router.push(ROUTES.flightBookingDetail(bookingId));
      }
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not change flight.',
      );
    } finally {
      setChanging(false);
    }
  };

  if (loadingBooking) return <Loading label="Loading flight booking..." />;
  if (loadError || !booking) {
    return <ErrorState message={loadError || 'Flight booking not found.'} />;
  }

  if (booking.status !== 'CONFIRMED') {
    return (
      <Card className="mx-auto max-w-xl space-y-4">
        <h1 className="text-xl font-semibold">Flight cannot be changed</h1>
        <p className="text-sm text-muted">
          Only confirmed bookings before departure can be changed (current
          status: {booking.status}).
        </p>
        <Link href={ROUTES.flightBookingDetail(booking._id)}>
          <Button variant="secondary">Back to Booking</Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={ROUTES.flightBookingDetail(booking._id)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Flight Booking</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold text-foreground">
            Change Flight / Date
          </h1>
          <BookingStatusBadge status={booking.status} />
        </div>
        <p className="text-sm text-muted">
          Pick another scheduled flight on the same route (
          <strong>
            {booking.departureAirport} &rarr; {booking.arrivalAirport}
          </strong>
          ) and cabin (<strong>{booking.cabinClass}</strong>).
        </p>
      </div>

      {/* Current Booking Summary */}
      <Card className="flex flex-wrap items-center justify-between gap-4 text-sm">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase text-muted">
            Current Flight ({booking.bookingReference})
          </p>
          <p className="font-semibold text-foreground">
            {booking.airlineName} {booking.flightNumber} &middot;{' '}
            {booking.departureAirport} &rarr; {booking.arrivalAirport}
          </p>
          <p className="text-xs text-muted">
            <LocalDateTime
              utc={booking.departureTime}
              zone={booking.departureTimeZone || 'UTC'}
            />
          </p>
        </div>
        <div className="text-right">
          <span className="text-xs text-muted">Current Paid Total</span>
          <p className="text-lg font-semibold text-foreground">
            <Money amount={booking.totalAmount} currency={booking.currency} />
          </p>
        </div>
      </Card>

      {/* Search New Date */}
      <Card>
        <form
          onSubmit={handleSearch}
          className="flex flex-col gap-4 sm:flex-row sm:items-end"
        >
          <FormField
            label="New Departure Date"
            htmlFor="new-flight-date"
            className="flex-1"
            required
          >
            <Input
              id="new-flight-date"
              type="date"
              value={newDate}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setNewDate(e.target.value)}
              required
            />
          </FormField>
          <Button type="submit" variant="primary" loading={searching}>
            <Search className="h-4 w-4" />
            <span>Search Replacement Flights</span>
          </Button>
        </form>
      </Card>

      {searchError && <ErrorState message={searchError} />}

      {/* Search Results */}
      {searchDone && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-foreground">
            Available Replacement Flights ({options.length})
          </h2>
          {options.length === 0 ? (
            <Card>
              <EmptyState
                title="No matching flights on this date"
                message={`Try another date for ${booking.departureAirport} → ${booking.arrivalAirport} in ${booking.cabinClass}.`}
              />
            </Card>
          ) : (
            options.map((f) => {
              const cabin = f.cabins.find(
                (c) => c.cabinClass === booking.cabinClass,
              );
              const isSelected = preview?.newFlightId === f.id;
              return (
                <Card
                  key={f.id}
                  className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${
                    isSelected ? 'border-primary ring-2 ring-primary/20' : ''
                  }`}
                >
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2">
                      <Plane className="h-4 w-4 text-primary" />
                      <span className="font-semibold">
                        {f.airline.name} {f.flightNumber}
                      </span>
                      <Badge variant="neutral">{booking.cabinClass}</Badge>
                    </div>
                    <p className="text-xs text-muted">
                      <Calendar className="mr-1 inline h-3.5 w-3.5" />
                      <LocalDateTime
                        utc={f.departureTime}
                        zone={f.departureAirport.timeZone}
                      />{' '}
                      &rarr;{' '}
                      <LocalDateTime
                        utc={f.arrivalTime}
                        zone={f.arrivalAirport.timeZone}
                      />
                    </p>
                    {cabin && (
                      <p className="text-xs text-muted">
                        {cabin.availableSeats} seat(s) left &middot;{' '}
                        <Money amount={cabin.price} currency={cabin.currency} />{' '}
                        / seat
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant={isSelected ? 'primary' : 'secondary'}
                    loading={previewLoading && isSelected}
                    onClick={() => handleSelectOption(f.id)}
                  >
                    {isSelected ? 'Selected' : 'Select & Preview'}
                  </Button>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Fare Difference Preview & Confirm / Stripe Payment */}
      {preview && (
        <Card className="space-y-4 border-primary/30">
          <h2 className="text-base font-semibold text-foreground">
            Fare Difference Summary
          </h2>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-muted">
              <span>New Flight</span>
              <span className="font-medium text-foreground">
                {preview.newAirlineName} {preview.newFlightNumber}
              </span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Current Total</span>
              <Money
                amount={preview.currentTotalAmount}
                currency={preview.currency}
              />
            </div>
            <div className="flex justify-between text-muted">
              <span>New Total</span>
              <Money
                amount={preview.newTotalAmount}
                currency={preview.currency}
              />
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>
                {preview.action === 'PAY_DIFFERENCE'
                  ? 'Additional Amount to Pay'
                  : preview.action === 'REFUND_DIFFERENCE'
                    ? 'Refund Amount'
                    : 'Fare Difference'}
              </span>
              <span
                className={
                  preview.action === 'REFUND_DIFFERENCE'
                    ? 'text-success'
                    : preview.action === 'PAY_DIFFERENCE'
                      ? 'text-warning'
                      : 'text-primary'
                }
              >
                <Money
                  amount={Math.abs(preview.fareDifference)}
                  currency={preview.currency}
                />
              </span>
            </div>
          </div>

          {!paymentStep ? (
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={changing}
              onClick={handleConfirmChange}
            >
              {preview.action === 'PAY_DIFFERENCE'
                ? 'Proceed to Pay Fare Difference'
                : preview.action === 'REFUND_DIFFERENCE'
                  ? 'Confirm Change & Issue Refund'
                  : 'Confirm Even Exchange'}
            </Button>
          ) : stripePromise ? (
            <Elements
              key={paymentStep.clientSecret}
              stripe={stripePromise}
              options={{ clientSecret: paymentStep.clientSecret }}
            >
              <FareDifferenceStripeForm
                bookingId={booking._id}
                newFlightId={paymentStep.newFlightId}
                stripePaymentIntentId={paymentStep.stripePaymentIntentId}
                amount={paymentStep.amount}
                currency={paymentStep.currency}
                onSuccess={() => {
                  toast.success('Fare difference paid and flight changed!');
                  router.push(ROUTES.flightBookingDetail(booking._id));
                }}
              />
            </Elements>
          ) : (
            <ErrorState message="Missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY in frontend/.env.local" />
          )}
        </Card>
      )}
    </div>
  );
}