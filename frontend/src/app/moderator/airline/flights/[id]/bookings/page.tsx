import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FlightBookingsView } from '@/features/flights/FlightBookingsView';
import { FlightPassengerExport } from '@/features/flights/FlightPassengerExport';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { loadFlightDetails } from '@/features/flights/details-data';
import {
  flightBookingsPageHref,
  readFlightBookingsPage,
  type FlightBookingList,
} from '@/features/flights/flight-bookings';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Flight bookings | Safarny',
  robots: { index: false, follow: false },
};

export default async function FlightBookingsPage({
  params,
  searchParams,
}: PageProps<'/moderator/airline/flights/[id]/bookings'>) {
  const user = await requireRole('AIRLINE_MODERATOR');
  if (user.providerType !== 'airline' || !user.providerId) redirect(ROUTES.forbidden);

  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const flightId = id.toLowerCase();
  const path = ROUTES.moderatorAirlineFlightBookings(flightId);
  const page = readFlightBookingsPage((await searchParams).page);
  const returnPath = flightBookingsPageHref(path, page);

  let bookings: FlightBookingList;
  try {
    bookings = await serverFetch<FlightBookingList>(
      `/api/flights/${flightId}/bookings?page=${page}`,
      { auth: true },
    );
    if (!Array.isArray(bookings?.items) || !Array.isArray(bookings?.cabins)) {
      throw new Error('Invalid flight bookings response');
    }
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect(loginHref(returnPath));
      if (error.status === 403) redirect(ROUTES.forbidden);
      if (error.status === 404) notFound();
    }
    return <FlightSearchError message="Flight bookings could not be loaded. Try again." />;
  }

  const lastPage = Math.max(bookings.totalPages, 1);
  if (page > lastPage) redirect(flightBookingsPageHref(path, lastPage));

  // The authorised booking read works for historical flights too. The public overview is optional.
  const details = await loadFlightDetails(flightId);
  const flight =
    details.kind === 'success' && details.flight.airlineId === user.providerId.toLowerCase()
      ? details.flight
      : undefined;

  return (
    <div className="min-w-0 space-y-4">
      <Link
        href={flight ? ROUTES.moderatorAirlineFlightDetail(flightId) : ROUTES.moderatorAirline}
        prefetch={false}
        className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" />{' '}
        {flight ? 'Back to flight management' : 'Back to dashboard'}
      </Link>
      <FlightBookingsView
        flight={flight}
        bookings={bookings}
        path={path}
        exportAction={<FlightPassengerExport flightId={flightId} returnPath={returnPath} />}
      />
    </div>
  );
}
