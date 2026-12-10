// Owner: M4 (Req: HTL-03) - Dynamic SSR
import type { Metadata } from 'next';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { AddRoomForm } from '@/features/hotels/AddRoomForm';
import { firstValue } from '@/features/hotels/search';
import { ModeratorRoom, RoomsListResponse } from '@/features/hotels/moderator-types';

export const metadata: Metadata = {
  title: 'Rooms | Safarny',
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ModeratorRoomsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;
  const raw = await searchParams;
  const page = Math.max(1, Number.parseInt(firstValue(raw.page) ?? '1', 10) || 1);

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

  let result: RoomsListResponse | null = null;
  let errorMessage: string | null = null;
  try {
    result = await serverFetch<RoomsListResponse>(
      `/api/hotels/${hotelId}/rooms?page=${page}&limit=10`,
    );
  } catch (err) {
    errorMessage =
      err instanceof ApiError && err.status === 404
        ? 'Your assigned hotel could not be found.'
        : 'We could not load your rooms.';
  }

  return (
    <div className="min-w-0 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">Rooms</h1>
        <p className="mt-1 text-sm text-muted">
          Add rooms and manage their prices, dates and status.
        </p>
      </header>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Add a room</h2>
        <AddRoomForm hotelId={hotelId} />
      </Card>

      {errorMessage && <ErrorState message={errorMessage} />}

      {result && result.data.length === 0 && (
        <EmptyState
          title="No rooms yet"
          message="Add your first room with the form above."
        />
      )}

      {result && result.data.length > 0 && (
        <section aria-label="Room list" className="space-y-4">
          <p className="text-sm text-muted">
            {result.total} {result.total === 1 ? 'room' : 'rooms'}
          </p>
          <DataTable<ModeratorRoom>
            rows={result.data}
            rowKey={(room) => room._id}
            columns={[
              { key: 'roomNumber', header: 'Room' },
              { key: 'type', header: 'Type' },
              { key: 'beds', header: 'Beds' },
              { key: 'maxOccupancy', header: 'Max guests' },
              {
                key: 'pricePerNight',
                header: 'Price / night',
                render: (room) => <Money amount={room.pricePerNight} />,
              },
              {
                key: 'isActive',
                header: 'Status',
                render: (room) => (
                  <Badge variant={room.isActive ? 'success' : 'neutral'}>
                    {room.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                ),
              },
              {
                key: 'manage',
                header: '',
                render: (room) => (
                  <Link
                    href={ROUTES.moderatorHotelRoomDetail(room._id)}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Manage
                  </Link>
                ),
              },
            ]}
          />
          <Pagination page={result.page} totalPages={result.totalPages} />
        </section>
      )}
    </div>
  );
}
