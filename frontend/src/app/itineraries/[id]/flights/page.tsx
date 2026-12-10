import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { loginHref } from '@/lib/auth-redirect';
import { sget } from '@/features/itineraries/server';
import { flightLookupQuery, itemsOf, normalizeItinerary, normalizeLookupFlight } from '@/features/itineraries/contract';
import { lastDayDate } from '@/features/itineraries/grouping';
import { Button, Card, EmptyState, LocalDateTime, Money } from '@/features/itineraries/ui';
import { FlightLookupForm } from '@/features/itineraries/FlightLookupForm';

// Rendering: Dynamic SSR (ITN-26)
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Find flights for this itinerary' };

type SP = {
  origin?: string; tripType?: string; departDate?: string; returnDate?: string;
  adults?: string; children?: string; infants?: string; cabin?: string; searched?: string;
};

export default async function ItineraryFlightsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getSession();
  if (!user) redirect(loginHref(`/itineraries/${id}/flights`));

  const it = normalizeItinerary(await sget<unknown>(`/itineraries/${id}`, `/itineraries/${id}/flights`));
  const tripType = sp.tripType === 'one-way' ? 'one-way' : 'round-trip';
  const defaults = {
    origin: sp.origin ?? '',
    tripType: tripType as 'one-way' | 'round-trip',
    departDate: sp.departDate ?? it.startDate,            // default dates come from the itinerary
    returnDate: sp.returnDate ?? lastDayDate(it),
    adults: Math.max(1, Number(sp.adults) || 1),
    children: Math.max(0, Number(sp.children) || 0),
    infants: Math.max(0, Number(sp.infants) || 0),
    cabin: sp.cabin ?? '',
  };

  let flights: ReturnType<typeof normalizeLookupFlight>[] | null = null;
  if (sp.searched && defaults.origin) {
    const raw = await sget<unknown>(`/itineraries/${id}/flights?${flightLookupQuery(defaults)}`, `/itineraries/${id}/flights`);
    flights = itemsOf(raw).map(normalizeLookupFlight);
  }
  // frozen hand-off (URL only): /flights/<flightId>?adults=&children=&infants=&cabin=
  const handoff = (flightId: string) =>
    `/flights/${flightId}?${new URLSearchParams({ adults: String(defaults.adults), children: String(defaults.children), infants: String(defaults.infants), cabin: defaults.cabin })}`;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
        <Link href="/itineraries" className="hover:underline">My itineraries</Link> /{' '}
        <Link href={`/itineraries/${id}`} className="hover:underline">{it.title}</Link> / Flights
      </nav>
      <h1 className="text-2xl font-bold">Find flights</h1>
      <FlightLookupForm itineraryId={id} defaults={defaults} />

      {flights && (flights.length === 0 ? (
        <EmptyState title="No flights found" message="Try different dates, another departure airport, or a different cabin." />
      ) : (
        <ul className="space-y-4">
          {flights.map((f) => (
            <li key={f.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h2 className="font-semibold"><Link href={handoff(f.id)} className="hover:underline">{f.airline} {f.flightNumber}</Link></h2>
                  <p className="text-sm text-gray-600">
                    {f.from} → {f.to} ·{' '}
                    {f.fromZone ? <LocalDateTime utc={f.departureUtc} zone={f.fromZone} withZone /> : f.departureUtc}
                    {' – '}
                    {f.toZone ? <LocalDateTime utc={f.arrivalUtc} zone={f.toZone} withZone /> : f.arrivalUtc}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  {f.price != null && <p className="text-sm">from <strong><Money amount={f.price} currency={f.currency ?? undefined} /></strong></p>}
                  <Link href={handoff(f.id)}><Button type="button">View flight</Button></Link>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ))}
    </main>
  );
}
