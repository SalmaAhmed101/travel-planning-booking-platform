// Owner: M4 (Req: HTL-11, HTL-12) - Dynamic SSR
import type { Metadata } from 'next';
import Link from 'next/link';
import { serverFetch } from '@/lib/server-api';
import { ApiError } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { HotelSearchForm } from '@/features/hotels/HotelSearchForm';
import { HotelCard } from '@/features/hotels/HotelCard';
import { HotelSearchResponse } from '@/features/hotels/types';
import { buildQuery, firstValue, pickSearchValues } from '@/features/hotels/search';

export const metadata: Metadata = {
  title: 'Find a hotel | Safarny',
  description: 'Search hotels by city or country, dates and guests, then filter by price and rating.',
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function HotelsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const raw = await searchParams;
  const values = pickSearchValues(raw);
  const page = Math.max(1, Number.parseInt(firstValue(raw.page) ?? '1', 10) || 1);
  const hasSearch = Boolean(
    values.city || values.country || values.checkIn || values.checkOut,
  );

  let result: HotelSearchResponse | null = null;
  let errorMessage: string | null = null;

  if (hasSearch) {
    try {
      result = await serverFetch<HotelSearchResponse>(
        `/api/hotels/search?${buildQuery(values, page).toString()}`,
        { auth: false },
      );
    } catch (err) {
      // backend rule errors (400) are shown to the user; anything else goes to error.tsx
      if (err instanceof ApiError && err.status === 400) {
        errorMessage = err.message;
      } else {
        throw err;
      }
    }
  }

  const detailsQuery = new URLSearchParams(
    Object.entries({
      checkIn: values.checkIn,
      checkOut: values.checkOut,
      guests: values.guests,
      rooms: values.rooms,
    }).filter(([, v]) => !!v) as [string, string][],
  ).toString();

  const nights = result?.data[0]?.nights;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">Find a hotel</h1>
        <p className="mt-1 text-sm text-muted">
          Search by city or country, dates and guests.
        </p>
      </header>

      <Card>
        <HotelSearchForm key={JSON.stringify(values)} initial={values} />
      </Card>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {errorMessage}
        </div>
      )}

      {!hasSearch && (
        <EmptyState
          title="Where to next?"
          message="Choose a destination and your dates to see available hotels."
        />
      )}

      {result && result.data.length === 0 && (
        <EmptyState
          title="No hotels found"
          message="Try other dates, fewer guests or looser filters."
          action={
            <Link href="/hotels" className="text-sm font-medium text-primary hover:underline">
              Clear search
            </Link>
          }
        />
      )}

      {result && result.data.length > 0 && (
        <section aria-label="Search results" className="space-y-4">
          <p className="text-sm text-muted">
            {result.total} {result.total === 1 ? 'hotel' : 'hotels'} found
            {nights ? ` · ${nights} ${nights === 1 ? 'night' : 'nights'}` : ''}
          </p>
          <div className="space-y-4">
            {result.data.map((hotel) => (
              <HotelCard key={hotel.hotelId} hotel={hotel} detailsQuery={detailsQuery} />
            ))}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} />
        </section>
      )}
    </div>
  );
}
