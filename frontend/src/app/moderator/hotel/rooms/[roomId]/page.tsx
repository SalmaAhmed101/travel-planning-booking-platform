// Owner: M4 (Req: HTL-04, HTL-05, HTL-06) - Dynamic SSR + client components
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ROUTES } from '@/lib/nav';
import { serverFetch } from '@/lib/server-api';
import { requireRole } from '@/lib/session';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/feedback';
import { EditRoomForm } from '@/features/hotels/EditRoomForm';
import { RoomAvailability } from '@/features/hotels/RoomAvailability';
import { RoomStatusActions } from '@/features/hotels/RoomStatusActions';
import { ModeratorRoom, RoomsListResponse } from '@/features/hotels/moderator-types';

export const metadata: Metadata = {
  title: 'Manage room | Safarny',
  robots: { index: false, follow: false },
};

type Params = Promise<{ roomId: string }>;

// there is no "get one room" endpoint: find the room through the list endpoint
async function findRoom(hotelId: string, roomId: string): Promise<ModeratorRoom | null> {
  for (let page = 1; page <= 10; page++) {
    const res = await serverFetch<RoomsListResponse>(
      `/api/hotels/${hotelId}/rooms?page=${page}&limit=50`,
    );
    const hit = res.data.find((r) => r._id === roomId);
    if (hit) return hit;
    if (page >= res.totalPages) break;
  }
  return null;
}

export default async function ManageRoomPage({ params }: { params: Params }) {
  const user = await requireRole('HOTEL_MODERATOR');
  const hotelId = user.providerId;
  const { roomId } = await params;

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

  let room: ModeratorRoom | null = null;
  let failed = false;
  try {
    room = await findRoom(hotelId, roomId);
  } catch {
    failed = true;
  }
  if (failed) return <ErrorState message="We could not load this room." />;
  if (!room) notFound();

  return (
    <div className="min-w-0 space-y-6">
      <header className="space-y-2">
        <p className="text-sm">
          <Link href={ROUTES.moderatorHotelRooms} className="text-primary hover:underline">
            ← All rooms
          </Link>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-foreground">
            Room {room.roomNumber}
          </h1>
          <Badge variant={room.isActive ? 'success' : 'neutral'}>
            {room.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>
        <p className="text-sm text-muted">{room.type}</p>
      </header>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Room details</h2>
        <EditRoomForm hotelId={hotelId} room={room} />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Availability</h2>
        <RoomAvailability hotelId={hotelId} room={room} />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Status</h2>
        <RoomStatusActions hotelId={hotelId} room={room} />
      </Card>
    </div>
  );
}
