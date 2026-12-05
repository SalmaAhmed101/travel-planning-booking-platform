import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { BackToFlights } from '@/features/flights/FlightDetailsView';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { FlightBookingFlow } from '@/features/flights/FlightBookingFlow';
import {
  prepareBookingSelection,
  readBookingSelection,
} from '@/features/flights/booking-selection';
import { loadFlightDetails } from '@/features/flights/details-data';
import type { SearchParams } from '@/features/flights/search-query';
import { ROUTES } from '@/lib/nav';

export const metadata: Metadata = {
  title: 'Book your flight | Safarny',
  robots: { index: false, follow: false },
};

export default async function BookFlightPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const selected = readBookingSelection(await searchParams);
  const [outbound, inbound] = selected
    ? await Promise.all([
        loadFlightDetails(selected.flightId),
        selected.returnFlightId ? loadFlightDetails(selected.returnFlightId) : null,
      ])
    : [null, null];
  const transient = [outbound, inbound].some((result) => result?.kind === 'error');
  const booking =
    selected && outbound?.kind === 'success'
      ? prepareBookingSelection(
          selected,
          outbound.flight,
          inbound?.kind === 'success' ? inbound.flight : undefined,
        )
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <BackToFlights />
      <header className="rounded-2xl bg-petrol bg-linear-to-r from-petrol to-primary px-5 py-7 text-primary-foreground sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Book your flight</h1>
        {booking && (
          <p className="mt-2 text-sm text-primary-foreground/85">
            {booking.returnLeg ? 'Round trip' : 'One way'} ·{' '}
            {booking.outbound.flight.departureAirport.iataCode} to{' '}
            {booking.outbound.flight.arrivalAirport.iataCode}
          </p>
        )}
      </header>
      {booking && selected ? (
        <FlightBookingFlow
          key={selected.query.toString()}
          selection={{ ...booking, loginTarget: `${ROUTES.flightBook}?${selected.query}` }}
        />
      ) : transient ? (
        <FlightSearchError message="The selected flight details are temporarily unavailable." />
      ) : (
        <Card className="space-y-2" role="status">
          <h2 className="text-xl font-semibold">
            {selected ? 'This selection is unavailable' : 'Choose a flight and cabin'}
          </h2>
          <p className="text-sm text-muted">
            {selected
              ? 'Check that every flight and cabin still has seats for your party.'
              : 'Start from flight search and choose a cabin for each leg.'}
          </p>
          <Link
            href={ROUTES.flights}
            className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline"
          >
            Find flights
          </Link>
        </Card>
      )}
    </div>
  );
}
