// Owner: M4 (Req: HTL-11)
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Money } from '@/components/ui/Money';
import { HotelSearchResult } from './types';

export function HotelCard({
  hotel,
  detailsQuery,
}: {
  hotel: HotelSearchResult;
  detailsQuery: string;
}) {
  const photoUrl =
    typeof hotel.photo === 'string' ? hotel.photo : hotel.photo?.url;
  const stars = Math.max(0, Math.min(5, hotel.starClass ?? 0));
  const href = `/hotels/${hotel.hotelId}${detailsQuery ? `?${detailsQuery}` : ''}`;

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-col sm:flex-row">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={`${hotel.name} photo`}
            className="h-48 w-full object-cover sm:h-auto sm:w-56"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-48 w-full items-center justify-center bg-surface-muted text-sm text-muted sm:h-auto sm:w-56"
          >
            No photo
          </div>
        )}

        <div className="flex flex-1 flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              <Link href={href} className="hover:text-primary">
                {hotel.name}
              </Link>
            </h2>
            <p className="text-sm text-muted">
              {hotel.city_id} · {hotel.country_code}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {stars > 0 && (
                <span aria-label={`${stars} star hotel`} className="text-sm text-warning">
                  {'★'.repeat(stars)}
                </span>
              )}
              {hotel.ratingCount ? (
                <Badge variant="primary">
                  {(hotel.averageRating ?? 0).toFixed(1)} · {hotel.ratingCount} reviews
                </Badge>
              ) : (
                <Badge>No ratings yet</Badge>
              )}
              <Badge variant="success">
                {hotel.freeRooms} {hotel.freeRooms === 1 ? 'room' : 'rooms'} free
              </Badge>
            </div>
          </div>

          <div className="flex flex-col gap-1 sm:items-end sm:text-right">
            <p className="text-sm text-muted">From</p>
            <p className="text-xl font-semibold text-foreground">
              <Money amount={hotel.pricePerNight} />
              <span className="text-sm font-normal text-muted"> / night</span>
            </p>
            <p className="text-sm text-muted">
              <Money amount={hotel.totalPrice} /> for {hotel.nights}{' '}
              {hotel.nights === 1 ? 'night' : 'nights'}
            </p>
            <Link
              href={href}
              className="mt-1 inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              View rooms
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
