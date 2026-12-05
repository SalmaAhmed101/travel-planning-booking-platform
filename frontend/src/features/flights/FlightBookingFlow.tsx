'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Clock3 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { Loading } from '@/components/ui/feedback';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { useSession } from '@/lib/use-session';
import { applyBookingFieldErrors, bookingErrorMessage } from './booking-errors';
import { createPassengerSchema, toBookingSubmission, type PassengerForm } from './booking-form';
import type {
  BookingSelection,
  BookingSubmission,
  BookingSummary,
  FlightSeatHold,
} from './booking-types';
import { BookingTripCard, FlightBookingSummary } from './FlightBookingSummary';
import { PassengerFields } from './PassengerFields';

const primaryLink =
  'inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

interface ReviewedBooking {
  submission: BookingSubmission;
  summary: BookingSummary;
}

export function FlightBookingFlow({ selection }: { selection: BookingSelection }) {
  const { user, loading } = useSession();
  if (loading)
    return (
      <Card role="status" aria-busy="true">
        <Loading label="Checking your session…" />
      </Card>
    );
  if (!user) {
    return (
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Sign in to book your flight</h2>
        <p className="text-sm text-muted">
          Your selected flights, cabin and traveler counts will be available when you return.
        </p>
        <Link href={loginHref(selection.loginTarget)} className={primaryLink} prefetch={false}>
          Sign in
        </Link>
      </Card>
    );
  }
  if (user.role !== 'REGISTERED_USER') {
    return (
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">A traveler account is required</h2>
        <p className="text-sm text-muted">
          Sign in with a registered traveler account to make a booking.
        </p>
      </Card>
    );
  }
  return <BookingForm key={user.id} selection={selection} />;
}

function BookingForm({ selection }: { selection: BookingSelection }) {
  const schema = useMemo(() => createPassengerSchema(selection), [selection]);
  const form = useForm<PassengerForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      passengers: selection.passengerTypes.map(() => ({
        firstName: '',
        lastName: '',
        dateOfBirth: '',
        passportNumber: '',
        outboundBags: [],
        returnBags: [],
      })),
    },
  });
  const [review, setReview] = useState<ReviewedBooking | null>(null);
  const [held, setHeld] = useState<FlightSeatHold | null>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [retryHold, setRetryHold] = useState(false);
  const inFlight = useRef(false);
  const holdKey = useRef<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (review && !held) document.getElementById('booking-summary-title')?.focus();
  }, [review, held]);

  async function preview(values: PassengerForm) {
    if (inFlight.current) return;
    inFlight.current = true;
    setMessage('');
    setPending(true);
    const submission = toBookingSubmission(selection, values);
    try {
      const summary = await apiFetch<BookingSummary>('/api/flight-bookings', {
        method: 'POST',
        json: submission,
      });
      holdKey.current = null;
      setRetryHold(false);
      setReview({ submission, summary });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace(loginHref(selection.loginTarget));
      } else if (!applyBookingFieldErrors(form, error)) {
        setMessage(bookingErrorMessage(error, 'We could not load the booking summary. Try again.'));
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  async function holdSeats() {
    if (!review || inFlight.current || held) return;
    inFlight.current = true;
    setPending(true);
    setMessage('');
    try {
      const key = (holdKey.current ??= crypto.randomUUID());
      const reservation = await apiFetch<FlightSeatHold>('/api/flight-bookings/hold', {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        json: review.submission,
      });
      setHeld(reservation);
      setRetryHold(false);
      if (
        reservation.totalAmount === review.summary.totalAmount &&
        reservation.currency === review.summary.currency
      ) {
        router.replace(ROUTES.checkoutFlight(reservation.bookingId));
      }
    } catch (error) {
      const status = error instanceof ApiError ? error.status : null;
      if (status === null || status >= 500) {
        setRetryHold(true);
        setMessage(
          'We could not confirm whether seats were held. Retry to check the same reservation.',
        );
      } else if (status === 401) {
        router.replace(loginHref(selection.loginTarget));
      } else {
        holdKey.current = null;
        setRetryHold(false);
        if (applyBookingFieldErrors(form, error)) setReview(null);
        else
          setMessage(
            bookingErrorMessage(
              error,
              'We could not hold these seats. Update your booking and try again.',
            ),
          );
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (held) {
    const totalChanged =
      held.totalAmount !== review?.summary.totalAmount || held.currency !== review.summary.currency;
    return (
      <Card className="space-y-4 border-success/30" role="status">
        <h2 className="text-xl font-semibold">Seats held</h2>
        <p className="text-sm text-muted">
          Pending payment · Complete checkout by{' '}
          <LocalDateTime utc={held.holdExpiresAt} zone="UTC" />.
        </p>
        <p className="text-sm font-semibold">
          {totalChanged ? 'The price changed. Your locked total is' : 'Locked total'}{' '}
          <Money amount={held.totalAmount} currency={held.currency} />
        </p>
        <Link href={ROUTES.checkoutFlight(held.bookingId)} className={primaryLink} prefetch={false}>
          Continue to checkout
        </Link>
      </Card>
    );
  }

  if (review) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <FlightBookingSummary summary={review.summary} />
        {message && (
          <p
            className="rounded-lg border border-danger/25 bg-surface p-3 text-sm text-danger"
            role="alert"
          >
            {message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            disabled={pending || retryHold}
            onClick={() => {
              holdKey.current = null;
              setReview(null);
              setMessage('');
            }}
          >
            Edit passengers
          </Button>
          <Button loading={pending} onClick={() => void holdSeats()}>
            <Clock3 size={16} aria-hidden="true" />
            {retryHold ? 'Retry seat hold' : 'Hold seats and continue'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <aside className="lg:col-start-2 lg:row-start-1 lg:self-start">
        <BookingTripCard outbound={selection.outbound} returnLeg={selection.returnLeg} />
      </aside>
      <form
        aria-label="Passenger details"
        autoComplete="off"
        noValidate
        className="min-w-0 lg:col-start-1 lg:row-start-1"
        onSubmit={(event) => void form.handleSubmit(preview, () => setMessage(''))(event)}
      >
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <legend className="mb-2 text-xl font-semibold">Passenger details</legend>
          <PassengerFields selection={selection} form={form} />
          {message && (
            <p
              className="rounded-lg border border-danger/25 bg-surface p-3 text-sm text-danger"
              role="alert"
            >
              {message}
            </p>
          )}
          <Button type="submit" loading={pending}>
            Review booking <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </fieldset>
      </form>
    </div>
  );
}
