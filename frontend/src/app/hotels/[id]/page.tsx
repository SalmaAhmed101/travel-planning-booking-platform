// Owner: M4 (Req: HTL-02, HTL-15) - Dynamic SSR + metadata
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverFetch } from '@/lib/server-api';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { Pagination } from '@/components/ui/Pagination';
import { RoomPicker } from '@/features/hotels/RoomPicker';
import { firstValue } from '@/features/hotels/search';
import {
  AvailableRoomsResponse,
  HotelDetails,
  HotelPolicies,
  HotelReviewsResponse,
} from '@/features/hotels/details-types';

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function loadHotel(id: string): Promise<HotelDetails | null> {
  try {
    const hotel = await serverFetch<HotelDetails>(`/api/hotels/${id}`, { auth: false });
    return hotel.isActive ? hotel : null;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

// policies and reviews are extras: if they fail, the page still works
async function optional<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const hotel = await loadHotel(id);
  if (!hotel) return { title: 'Hotel not found | Safarny' };
  return {
    title: `${hotel.name} | Safarny`,
    description:
      hotel.description?.slice(0, 160) ||
      `${hotel.name} in ${hotel.city_id}, ${hotel.country_code}`,
  };
}

export default async function HotelDetailsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const raw = await searchParams;

  const hotel = await loadHotel(id);
  if (!hotel) notFound();

  const checkIn = firstValue(raw.checkIn)?.trim() ?? '';
  const checkOut = firstValue(raw.checkOut)?.trim() ?? '';
  const guests = Number.parseInt(firstValue(raw.guests) ?? '', 10) || undefined;
  const roomsWanted = firstValue(raw.rooms)?.trim() ?? '';
  const roomsPage = Math.max(1, Number.parseInt(firstValue(raw.page) ?? '1', 10) || 1);
  const datesGiven = DATE.test(checkIn) && DATE.test(checkOut);

  const [policies, reviews] = await Promise.all([
    optional(serverFetch<HotelPolicies>(`/api/hotels/${id}/policies`, { auth: false })),
    optional(
      serverFetch<HotelReviewsResponse>(`/api/hotels/${id}/reviews?page=1&pageSize=3`, {
        auth: false,
      }),
    ),
  ]);

  let available: AvailableRoomsResponse | null = null;
  let roomsError: string | null = null;
  if (datesGiven) {
    try {
      const qs = new URLSearchParams({
        checkIn,
        checkOut,
        page: String(roomsPage),
        limit: '10',
      });
      available = await serverFetch<AvailableRoomsResponse>(
        `/api/hotels/${id}/rooms/available?${qs.toString()}`,
        { auth: false },
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) roomsError = err.message;
      else throw err;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const tiers = [...(policies?.cancellationTiers ?? [])].sort(
    (a, b) => b.minDaysBefore - a.minDaysBefore,
  );
  const stars = Math.max(0, Math.min(5, hotel.starClass));

  return (
    <div className="space-y-8">
      {/* header */}
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{hotel.name}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {stars > 0 && (
            <span aria-label={`${stars} star hotel`} className="text-warning">
              {'★'.repeat(stars)}
            </span>
          )}
          <span>
            {hotel.address} · {hotel.city_id}, {hotel.country_code}
          </span>
          {hotel.ratingCount > 0 ? (
            <Badge variant="primary">
              {hotel.averageRating.toFixed(1)} · {hotel.ratingCount}{' '}
              {hotel.ratingCount === 1 ? 'review' : 'reviews'}
            </Badge>
          ) : (
            <Badge>No ratings yet</Badge>
          )}
        </div>
      </header>

      {/* photos */}
      {hotel.photos.length > 0 ? (
        <section
          aria-label="Photos"
          className={`grid gap-2 ${
            hotel.photos.length === 1 ? 'grid-cols-1' : 'sm:grid-cols-2'
          }`}
        >
      {hotel.photos.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt={`${hotel.name} photo ${i + 1}`}
              className={`w-full rounded-xl object-cover ${
                i === 0 && hotel.photos.length >= 3
                  ? 'h-64 sm:row-span-2 sm:h-[328px]'
                  : hotel.photos.length === 2
                    ? 'h-64'
                    : i === 0
                      ? 'h-72'
                      : 'h-32 sm:h-40'
              }`}
            />
          ))}
        </section>
      ) : (
        <div className="flex h-40 items-center justify-center rounded-xl bg-surface-muted text-sm text-muted">
          No photos yet
        </div>
      )}

      {/* about */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">About this hotel</h2>
            <p className="whitespace-pre-line text-sm text-secondary-foreground">
              {hotel.description || 'No description has been added yet.'}
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">Amenities</h2>
            {hotel.amenities.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {hotel.amenities.map((a) => (
                  <li key={a}>
                    <Badge>{a}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No amenities listed.</p>
            )}
          </div>
        </div>

        <Card className="space-y-3 self-start">
          <h2 className="text-lg font-semibold text-foreground">Policies</h2>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Check-in</dt>
              <dd className="text-foreground">{policies?.checkInTime || 'Not specified'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Check-out</dt>
              <dd className="text-foreground">{policies?.checkOutTime || 'Not specified'}</dd>
            </div>
          </dl>
          <div>
            <p className="text-sm font-medium text-foreground">Cancellation</p>
            {tiers.length > 0 ? (
              <ul className="mt-1 space-y-1 text-sm text-secondary-foreground">
                {tiers.map((t) => (
                  <li key={t.minDaysBefore}>
                    {t.minDaysBefore}+ days before check-in: {t.refundPercentage}% refund
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">
                No cancellation tiers set by the hotel.
              </p>
            )}
            {policies?.cancellationNotes && (
              <p className="mt-2 text-xs text-muted">{policies.cancellationNotes}</p>
            )}
            {policies?.hotelNotes && (
              <p className="mt-2 text-xs text-muted">{policies.hotelNotes}</p>
            )}
          </div>
        </Card>
      </section>

      {/* rooms */}
      <section aria-label="Rooms" className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground">Rooms</h2>

        <Card padding="sm">
          <form method="get" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <FormField label="Check-in" htmlFor="checkIn">
              <Input id="checkIn" name="checkIn" type="date" min={today} defaultValue={checkIn} required />
            </FormField>
            <FormField label="Check-out" htmlFor="checkOut">
              <Input id="checkOut" name="checkOut" type="date" min={today} defaultValue={checkOut} required />
            </FormField>
            <FormField label="Guests" htmlFor="guests">
              <Input id="guests" name="guests" type="number" min={1} max={100} defaultValue={guests ?? 2} />
            </FormField>
            <FormField label="Rooms" htmlFor="rooms">
              <Input id="rooms" name="rooms" type="number" min={1} max={20} defaultValue={roomsWanted || '1'} />
            </FormField>
            <Button type="submit">Check availability</Button>
          </form>
        </Card>

        {roomsError && (
          <div
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {roomsError}
          </div>
        )}

        {!datesGiven && !roomsError && (
          <EmptyState
            title="Choose your dates"
            message="Enter check-in and check-out dates to see which rooms are available."
          />
        )}

        {available && available.data.length === 0 && (
          <EmptyState
            title="No rooms available"
            message="No rooms are free for these dates. Try different dates."
          />
        )}

        {available && available.data.length > 0 && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              {available.total} {available.total === 1 ? 'room' : 'rooms'} available ·{' '}
              {formatDate(available.checkIn)} to {formatDate(available.checkOut)} ·{' '}
              {available.nights} {available.nights === 1 ? 'night' : 'nights'}
            </p>
            <RoomPicker
              hotelId={id}
              checkIn={available.checkIn}
              checkOut={available.checkOut}
              guests={guests}
              nights={available.nights}
              rooms={available.data}
            />
            <Pagination page={available.page} totalPages={available.totalPages} />
          </div>
        )}
      </section>

      {/* reviews */}
      <section aria-label="Reviews" className="space-y-4">
        <h2 className="text-xl font-semibold text-foreground">Latest reviews</h2>
        {reviews && reviews.reviews.items.length > 0 ? (
          <>
            <ul className="space-y-3">
              {reviews.reviews.items.map((r) => (
                <li key={r._id}>
                  <Card padding="sm" className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {r.author.fullName ?? 'Deleted user'}
                      </p>
                      <p className="text-xs text-muted">{formatDate(r.createdAt)}</p>
                    </div>
                    <p aria-label={`${r.rating} out of 5`} className="text-sm text-warning">
                      {'★'.repeat(r.rating)}
                      <span className="text-border">{'★'.repeat(5 - r.rating)}</span>
                    </p>
                    {r.comment && (
                      <p className="text-sm text-secondary-foreground">{r.comment}</p>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
            <Link
              href={`/reviews/hotel/${id}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              All reviews ({reviews.stats.count})
            </Link>
          </>
        ) : (
          <EmptyState title="No reviews yet" message="Guests can review after their stay." />
        )}
      </section>
    </div>
  );
}
