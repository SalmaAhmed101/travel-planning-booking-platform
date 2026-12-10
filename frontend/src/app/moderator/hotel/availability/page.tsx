// Owner: M4 (Req: HTL-08) - Dynamic SSR
import type { Metadata } from 'next';
import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { AvailabilityGrid } from '@/features/hotels/AvailabilityGrid';
import { HotelAvailabilityResponse } from '@/features/hotels/availability-types';
import { addDays, nightsBetween, todayUtc } from '@/features/hotels/dates';
import { firstValue } from '@/features/hotels/search';

export const metadata: Metadata = {
  title: 'Availability | Safarny',
  robots: { index: false, follow: false },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NIGHTS = 31;
const DEFAULT_NIGHTS = 14;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ModeratorAvailabilityPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;
  const raw = await searchParams;

  const rawFrom = firstValue(raw.from)?.trim() ?? '';
  const rawTo = firstValue(raw.to)?.trim() ?? '';
  const page = Math.max(1, Number.parseInt(firstValue(raw.page) ?? '1', 10) || 1);

  const from = DATE.test(rawFrom) ? rawFrom : todayUtc();
  const to = DATE.test(rawTo) ? rawTo : addDays(from, DEFAULT_NIGHTS);

  let formError: string | null = null;
  if (to <= from) formError = 'The end date must be after the start date.';
  else if (nightsBetween(from, to) > MAX_NIGHTS)
    formError = `Choose at most ${MAX_NIGHTS} nights at a time.`;

  if (!hotelId) {
    return (
      <Card role="status">
        <EmptyState
          title="No hotel assigned"
          message="Ask an administrator to assign a hotel to your moderator account."
        />
      </Card>
    );
  }

  let result: HotelAvailabilityResponse | null = null;
  let errorMessage: string | null = null;
  if (!formError) {
    try {
      const qs = new URLSearchParams({ from, to, page: String(page), limit: '20' });
      result = await serverFetch<HotelAvailabilityResponse>(
        `/api/hotels/${hotelId}/availability?${qs.toString()}`,
      );
    } catch (err) {
      errorMessage =
        err instanceof ApiError && err.status === 400
          ? err.message
          : 'We could not load the availability.';
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">Availability</h1>
        <p className="mt-1 text-sm text-muted">
          See which rooms are free, booked or blocked for each night.
        </p>
      </header>

      <Card padding="sm">
        <form method="get" className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <FormField label="From (first night)" htmlFor="from">
            <Input id="from" name="from" type="date" defaultValue={from} required />
          </FormField>
          <FormField label="To (check-out day)" htmlFor="to">
            <Input id="to" name="to" type="date" defaultValue={to} required />
          </FormField>
          <Button type="submit">Show availability</Button>
        </form>
      </Card>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {formError}
        </div>
      )}

      {errorMessage && <ErrorState message={errorMessage} />}

      {result && result.data.length === 0 && (
        <EmptyState
          title="No rooms yet"
          message="Add rooms on the Rooms page to see their availability here."
        />
      )}

      {result && result.data.length > 0 && (
        <section aria-label="Availability grid" className="space-y-4">
          <AvailabilityGrid rooms={result.data} from={result.from} to={result.to} />
          <Pagination page={result.page} totalPages={result.totalPages} />
        </section>
      )}
    </div>
  );
}
