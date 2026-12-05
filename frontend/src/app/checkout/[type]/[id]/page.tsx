import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { getSession } from '@/lib/session';
import { ErrorState } from '@/components/ui/feedback';
import { CheckoutClient } from '@/features/bookings/CheckoutClient';
import type {
  BookingPoliciesResponse,
  CheckoutBookingType,
  FlightBookingRecord,
  HotelBookingRecord,
} from '@/features/bookings/types';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage({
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
    redirect(loginHref(`/checkout/${bookingType}/${id}`));
  }

  const bookingEndpoint =
    bookingType === 'flight'
      ? `/api/flight-bookings/${id}`
      : `/api/hotel-bookings/${id}`;

  let booking: FlightBookingRecord | HotelBookingRecord;
  let policyInfo: BookingPoliciesResponse;

  try {
    const [b, p] = await Promise.all([
      serverFetch<FlightBookingRecord | HotelBookingRecord>(bookingEndpoint),
      serverFetch<BookingPoliciesResponse>(
        `/api/bookings/${bookingType}/${id}/policies`,
      ),
    ]);
    booking = b;
    policyInfo = p;
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirect(loginHref(`/checkout/${bookingType}/${id}`));
      }
      if (err.status === 403) {
        redirect(ROUTES.forbidden);
      }
      if (err.status === 404) {
        notFound();
      }
      return <ErrorState message={err.message} />;
    }
    return <ErrorState message="Could not load checkout details." />;
  }

  if (booking.status === 'CONFIRMED' || booking.status === 'COMPLETED') {
    redirect(ROUTES.checkoutConfirmation(bookingType, id));
  }

  return (
    <CheckoutClient
      bookingType={bookingType}
      booking={booking}
      policyInfo={policyInfo}
    />
  );
}