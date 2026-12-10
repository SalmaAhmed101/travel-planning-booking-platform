import type { Metadata } from 'next';
import Link from 'next/link';
import type { Paginated } from '@/lib/types';
import { Button, EmptyState, Pagination } from '@/features/itineraries/ui';
import { sget } from '@/features/itineraries/server';
import { normalizeItinerary } from '@/features/itineraries/contract';
import { ItineraryCard } from '@/features/itineraries/ItineraryCard';

// Rendering: Dynamic SSR (per-user data, route map / description section 9)
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'My itineraries' };

export default async function MyItinerariesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await sget<Paginated<unknown>>(
    `/itineraries?page=${page}&pageSize=10`,
    `/itineraries${page > 1 ? `?page=${page}` : ''}`,
  );
  // ITN-03: most recently updated first (the backend should already do this; sorting is a safety net)
  const items = (data.items ?? [])
    .map(normalizeItinerary)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My itineraries</h1>
        <Link href="/itineraries/new"><Button type="button">New itinerary</Button></Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No itineraries yet"
          message="Plan your first trip day by day and keep the budget in one place."
          action={<Link href="/itineraries/new"><Button type="button">Create your first itinerary</Button></Link>}
        />
      ) : (
        <>
          <ul className="space-y-4">
            {items.map((it) => (
              <li key={it.id}><ItineraryCard it={it} href={`/itineraries/${it.id}`} /></li>
            ))}
          </ul>
          <Pagination page={data.page ?? page} totalPages={data.totalPages ?? 1} />
        </>
      )}
    </main>
  );
}
