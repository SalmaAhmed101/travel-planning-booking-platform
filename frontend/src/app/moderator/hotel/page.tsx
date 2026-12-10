// Owner: M4 (Req: ACC-04) - Dynamic SSR: the hotel moderator's landing page
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { HotelDetails } from '@/features/hotels/details-types';
import { HotelReservationsResponse } from '@/features/hotels/reservations-types';
import { RoomsListResponse } from '@/features/hotels/moderator-types';

export const metadata: Metadata = {
  title: 'Hotel dashboard | Safarny',
  robots: { index: false, follow: false },
};

const LINKS = [
  { href: ROUTES.moderatorHotelRooms, title: 'Rooms', text: 'Add, edit and deactivate rooms.' },
  { href: ROUTES.moderatorHotelAvailability, title: 'Availability', text: 'See booked and blocked nights.' },
  { href: ROUTES.moderatorHotelReservations, title: 'Reservations', text: 'Guests who booked your hotel.' },
  { href: ROUTES.moderatorHotelPolicies, title: 'Policies', text: 'Check-in times and cancellation rules.' },
  { href: ROUTES.moderatorHotelProfile, title: 'Hotel profile', text: 'Name, photos, stars and amenities.' },
];

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-foreground">
        {value === null ? '—' : value}
      </p>
    </Card>
  );
}

export default async function ModeratorHotelDashboardPage() {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;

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

  const [hotel, rooms, confirmed, completed, cancelled] = await Promise.all([
    safe(serverFetch<HotelDetails>(`/api/hotels/${hotelId}`, { auth: false })),
    safe(serverFetch<RoomsListResponse>(`/api/hotels/${hotelId}/rooms?limit=1`)),
    safe(serverFetch<HotelReservationsResponse>(`/api/hotels/${hotelId}/reservations?status=CONFIRMED`)),
    safe(serverFetch<HotelReservationsResponse>(`/api/hotels/${hotelId}/reservations?status=COMPLETED`)),
    safe(serverFetch<HotelReservationsResponse>(`/api/hotels/${hotelId}/reservations?status=CANCELLED`)),
  ]);

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-foreground">
          {hotel ? hotel.name : 'Your hotel'}
        </h1>
        {hotel && (
          <Badge variant={hotel.isActive ? 'success' : 'danger'}>
            {hotel.isActive ? 'Active' : 'Inactive'}
          </Badge>
        )}
        {hotel && (
          <span className="text-sm text-muted">
            {'★'.repeat(hotel.starClass)} · rating {hotel.averageRating.toFixed(1)} ({hotel.ratingCount})
          </span>
        )}
      </header>

      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Rooms" value={rooms ? rooms.total : null} />
        <Stat label="Confirmed reservations" value={confirmed ? confirmed.total : null} />
        <Stat label="Completed stays" value={completed ? completed.total : null} />
        <Stat label="Cancelled" value={cancelled ? cancelled.total : null} />
      </section>

      <section aria-label="Shortcuts" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          >
            <p className="font-medium text-foreground">{l.title}</p>
            <p className="mt-1 text-sm text-muted">{l.text}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
