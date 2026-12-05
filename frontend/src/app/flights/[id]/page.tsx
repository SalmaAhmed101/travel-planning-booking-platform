import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { BackToFlights, FlightDetailsView } from '@/features/flights/FlightDetailsView';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { loadFlightDetails, type FlightDetails } from '@/features/flights/details-data';
import {
  isFlightId,
  isReturnFor,
  readDetailsSelection,
} from '@/features/flights/details-selection';
import type { SearchParams } from '@/features/flights/search-query';
import { loginHref } from '@/lib/auth-redirect';
import { ROUTES } from '@/lib/nav';
import { getSession } from '@/lib/session';

interface FlightDetailsProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata({ params }: FlightDetailsProps): Promise<Metadata> {
  const { id } = await params;
  const result = isFlightId(id) ? await loadFlightDetails(id.toLowerCase()) : null;
  if (result?.kind !== 'success') return { title: 'Flight details | Safarny' };

  const { flight } = result;
  const route = `${flight.departureAirport.iataCode} to ${flight.arrivalAirport.iataCode}`;
  return {
    title: `${flight.flightNumber} · ${route} | Safarny`,
    description: `View the schedule, cabin fares and baggage allowances for ${flight.airline.name} flight ${flight.flightNumber} from ${flight.departureAirport.name} to ${flight.arrivalAirport.name}.`,
  };
}

export default async function FlightDetailsPage({ params, searchParams }: FlightDetailsProps) {
  const [{ id }, rawSelection] = await Promise.all([params, searchParams]);
  if (!isFlightId(id)) notFound();

  const flightId = id.toLowerCase();
  const selection = readDetailsSelection(rawSelection);
  const returnFlightId = selection.returnFlightId?.toLowerCase();
  const [result, returnResult, user] = await Promise.all([
    loadFlightDetails(flightId),
    returnFlightId && returnFlightId !== flightId ? loadFlightDetails(returnFlightId) : null,
    getSession(),
  ]);

  if (result.kind === 'unavailable') notFound();
  if (result.kind === 'unauthenticated') {
    const query = selection.query.toString();
    redirect(loginHref(ROUTES.flightDetail(flightId) + (query ? `?${query}` : '')));
  }
  if (result.kind === 'forbidden') redirect(ROUTES.forbidden);
  if (result.kind === 'error') {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <BackToFlights />
        <h1 className="text-2xl font-semibold">Flight details</h1>
        <FlightSearchError message="Flight details are temporarily unavailable." />
      </div>
    );
  }

  let inbound: FlightDetails | undefined;
  let returnIssue: React.ReactNode;
  if (selection.roundTrip) {
    if (returnResult?.kind === 'success' && isReturnFor(result.flight, returnResult.flight)) {
      inbound = returnResult.flight;
    } else if (returnResult?.kind === 'error') {
      returnIssue = (
        <FlightSearchError message="Return flight details are temporarily unavailable." />
      );
    } else {
      returnIssue = (
        <Card role="status">
          <p className="font-medium">This return flight is unavailable for the selected trip.</p>
          <Link
            href={ROUTES.flights}
            className="mt-1 inline-block text-sm font-medium text-primary underline"
          >
            Choose another trip
          </Link>
        </Card>
      );
    }
  }

  return (
    <FlightDetailsView
      flight={result.flight}
      inbound={inbound}
      selection={selection}
      viewer={!user ? 'guest' : user.role === 'REGISTERED_USER' ? 'traveler' : 'staff'}
      returnIssue={returnIssue}
    />
  );
}
