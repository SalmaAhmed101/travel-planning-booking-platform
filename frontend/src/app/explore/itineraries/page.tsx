import type { Metadata } from 'next';
import { Suspense } from 'react';
import type { Paginated } from '@/lib/types';
import { sget } from '@/features/itineraries/server';
import { EmptyState, Pagination } from '@/features/itineraries/ui';
import { normalizeItinerary, publicSearchQuery } from '@/features/itineraries/contract';
import { ItineraryCard } from '@/features/itineraries/ItineraryCard';
import { PublicSearchForm } from '@/features/itineraries/PublicSearchForm';

// Rendering: Dynamic SSR (results depend on searchParams; public, so no login needed)
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Explore public itineraries',
  description: 'Browse day-by-day trip plans shared by travellers and clone them as your own.',
};

type SP = { q?: string; duration?: string; country?: string; city?: string; page?: string };

export default async function ExplorePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const query = publicSearchQuery({ q: sp.q, duration: sp.duration, country: sp.country, city: sp.city, page });
  const data = await sget<Paginated<unknown>>(`/itineraries/public/search?${query}`, '/explore/itineraries', { auth: false });
  const items = (data.items ?? []).map(normalizeItinerary);
  const filtered = Boolean(sp.q || sp.duration || sp.country || sp.city);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold">Explore public itineraries</h1>
      <Suspense fallback={null}><PublicSearchForm initial={sp} /></Suspense>
      {items.length === 0 ? (
        <EmptyState
          title={filtered ? 'No itineraries match your search' : 'No public itineraries yet'}
          message={filtered ? 'Try a different keyword, a longer duration range, or clear the filters.' : 'Be the first to share a trip plan.'}
        />
      ) : (
        <>
          <p className="text-sm text-gray-500" aria-live="polite">{data.total ?? items.length} result{(data.total ?? items.length) === 1 ? '' : 's'}</p>
          <ul className="space-y-4">
            {items.map((it) => (
              <li key={it.id}><ItineraryCard it={it} href={`/explore/itineraries/${it.id}`} showVisibility={false} /></li>
            ))}
          </ul>
          <Pagination page={data.page ?? page} totalPages={data.totalPages ?? 1} />
        </>
      )}
    </main>
  );
}
