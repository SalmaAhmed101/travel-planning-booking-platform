import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { loginHref } from '@/lib/auth-redirect';
import { errMessage, statusOf } from '@/features/itineraries/errors';
import { sget } from '@/features/itineraries/server';import { hotelLookupQuery, itemsOf, normalizeItinerary, normalizeLookupHotel } from '@/features/itineraries/contract';
import { addDaysISO, groupDays } from '@/features/itineraries/grouping';
import { Button, Card, EmptyState, Money } from '@/features/itineraries/ui';
import { HotelLookupForm } from '@/features/itineraries/HotelLookupForm';

// Rendering: Dynamic SSR (ITN-25). Results are re-fetched on the server for every searchParams change.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Find hotels for this itinerary' };

type SP = { group?: string; checkIn?: string; checkOut?: string; guests?: string; rooms?: string; searched?: string };

export default async function ItineraryHotelsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await getSession();
  if (!user) redirect(loginHref(`/itineraries/${id}/hotels`));

  const it = normalizeItinerary(await sget<unknown>(`/itineraries/${id}`, `/itineraries/${id}/hotels`));
  const groups = groupDays(it.days);
  const groupDates = groups.map((g) => {
    const last = g.days[g.days.length - 1];
    return { checkIn: g.days[0].date, checkOut: addDaysISO(last.date, 1) };
  });

  const gi = Math.min(Math.max(0, Number(sp.group) || 0), Math.max(0, groups.length - 1));
  const defaults = {
    group: gi,
    checkIn: sp.checkIn ?? groupDates[gi]?.checkIn ?? '',
    checkOut: sp.checkOut ?? groupDates[gi]?.checkOut ?? '',
    guests: Math.max(1, Number(sp.guests) || 2),
    rooms: Math.max(1, Number(sp.rooms) || 1),
  };

   let hotels: ReturnType<typeof normalizeLookupHotel>[] | null = null;
  let searchError: string | null = null;
  if (sp.searched && groups[gi]) {
    const q = hotelLookupQuery({ groupIndex: gi, city: groups[gi].city, ...defaults });
    try {
      const raw = await sget<unknown>(`/itineraries/${id}/hotels?${q}`, `/itineraries/${id}/hotels`);
      hotels = itemsOf(raw).map(normalizeLookupHotel);
    } catch (e) {
      if (statusOf(e) === 400) searchError = errMessage(e);
      else throw e;
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
        <Link href="/itineraries" className="hover:underline">My itineraries</Link> /{' '}
        <Link href={`/itineraries/${id}`} className="hover:underline">{it.title}</Link> / Hotels
      </nav>
      <h1 className="text-2xl font-bold">Find hotels</h1>

      {groups.length === 0 ? (
        <EmptyState title="Add days first" message="Hotels are searched per city group, so this itinerary needs at least one day."
          action={<Link href={`/itineraries/${id}/edit`}><Button type="button">Edit itinerary</Button></Link>} />
      ) : (
        <>
                   <HotelLookupForm itineraryId={id} groups={groups} groupDates={groupDates} defaults={defaults} />
          {searchError && <p role="alert" className="text-sm text-red-600">{searchError}</p>}
          {hotels && (hotels.length === 0 ? (
            <EmptyState title="No hotels available" message="Nothing is available in this city for those dates and guests. Try different dates or fewer rooms." />
          ) : (
            <ul className="space-y-4">
              {hotels.map((h) => {
                const href = `/hotels/${h.id}?${new URLSearchParams({ checkIn: defaults.checkIn, checkOut: defaults.checkOut, guests: String(defaults.guests), rooms: String(defaults.rooms) })}`;
                return (
                  <li key={h.id}>
                    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <h2 className="font-semibold"><Link href={href} className="hover:underline">{h.name}</Link></h2>
                        <p className="text-sm text-gray-600">
                          {h.city}{h.stars ? ` · ${h.stars}★` : ''}{h.rating != null ? ` · rated ${h.rating.toFixed(1)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        {h.pricePerNight != null && <p className="text-sm">from <strong><Money amount={h.pricePerNight} currency={h.currency ?? undefined} /></strong> / night</p>}
                        <Link href={href}><Button type="button">View hotel</Button></Link>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          ))}
        </>
      )}
    </main>
  );
}
