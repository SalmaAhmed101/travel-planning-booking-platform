// Owner: M4 (Req: HTL-06)
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { ROUTES } from '@/lib/nav';
import { Button } from '@/components/ui/Button';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { ModeratorRoom } from './moderator-types';

export function RoomStatusActions({
  hotelId,
  room,
}: {
  hotelId: string;
  room: ModeratorRoom;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<'status' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleStatus = async () => {
    if (room.isActive) {
      const ok = await confirm({
        title: 'Deactivate this room?',
        message:
          'It will no longer appear in search or be bookable. Existing reservations are kept.',
        confirmLabel: 'Deactivate',
        danger: true,
      });
      if (!ok) return;
    }
    setBusy('status');
    setError(null);
    try {
      await apiFetch(`/api/hotels/${hotelId}/rooms/${room._id}/status`, {
        method: 'PATCH',
        json: { isActive: !room.isActive },
      });
      toast.success(room.isActive ? 'Room deactivated' : 'Room reactivated');
      router.refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not change the room status';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete room ${room.roomNumber}?`,
      message:
        'This cannot be undone. A room that has ever been reserved cannot be deleted; deactivate it instead.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    setError(null);
    try {
      await apiFetch(`/api/hotels/${hotelId}/rooms/${room._id}`, { method: 'DELETE' });
      toast.success('Room deleted');
      router.push(ROUTES.moderatorHotelRooms);
      router.refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not delete the room';
      setError(message);
      toast.error(message);
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          loading={busy === 'status'}
          disabled={busy !== null}
          onClick={toggleStatus}
        >
          {room.isActive ? 'Deactivate room' : 'Reactivate room'}
        </Button>
        <Button
          variant="danger"
          loading={busy === 'delete'}
          disabled={busy !== null}
          onClick={remove}
        >
          Delete room
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
