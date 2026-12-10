// Owner: M4 (Req: HTL-15)
'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { AvailableRoom } from './details-types';

export function RoomPicker({
  hotelId,
  checkIn,
  checkOut,
  guests,
  nights,
  rooms,
}: {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  guests?: number;
  nights: number;
  rooms: AvailableRoom[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);

  const chosen = useMemo(
    () => rooms.filter((r) => selected.includes(r.roomId)),
    [rooms, selected],
  );
  const total = Math.round(chosen.reduce((s, r) => s + r.totalPrice, 0) * 100) / 100;
  const capacity = chosen.reduce((s, r) => s + r.maxOccupancy, 0);

  const toggle = (id: string) =>
    setSelected((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );

  const proceed = () => {
    const qs = new URLSearchParams({
      checkIn,
      checkOut,
      roomIds: selected.join(','),
    });
    if (guests) qs.set('guests', String(guests));
    router.push(`/hotels/${hotelId}/book?${qs.toString()}`);
  };

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {rooms.map((room) => {
          const isOn = selected.includes(room.roomId);
          return (
            <li key={room.roomId}>
              <label
                htmlFor={`room-${room.roomId}`}
                className={`flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  isOn ? 'border-primary bg-primary/5' : 'border-border bg-surface'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    id={`room-${room.roomId}`}
                    type="checkbox"
                    checked={isOn}
                    onChange={() => toggle(room.roomId)}
                    className="mt-1 h-4 w-4 accent-[var(--color-primary,#2563eb)]"
                  />
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">
                      {room.type} · Room {room.roomNumber}
                    </p>
                    <p className="text-sm text-muted">
                      {room.beds} {room.beds === 1 ? 'bed' : 'beds'} · up to{' '}
                      {room.maxOccupancy} {room.maxOccupancy === 1 ? 'guest' : 'guests'}
                    </p>
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="font-semibold text-foreground">
                    <Money amount={room.pricePerNight} />
                    <span className="text-sm font-normal text-muted"> / night</span>
                  </p>
                  <p className="text-sm text-muted">
                    <Money amount={room.totalPrice} /> for {nights}{' '}
                    {nights === 1 ? 'night' : 'nights'}
                  </p>
                </div>
              </label>
            </li>
          );
        })}
      </ul>

      <Card padding="sm" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm" aria-live="polite">
          {chosen.length === 0 ? (
            <span className="text-muted">Select one or more rooms to continue.</span>
          ) : (
            <>
              <p className="font-medium text-foreground">
                {chosen.length} {chosen.length === 1 ? 'room' : 'rooms'} selected ·{' '}
                <Money amount={total} />
              </p>
              {guests && capacity < guests && (
                <p className="text-danger">
                  These rooms hold {capacity} of your {guests} guests. Add another room.
                </p>
              )}
            </>
          )}
        </div>
        <Button size="lg" disabled={chosen.length === 0} onClick={proceed}>
          Continue to booking
        </Button>
      </Card>
    </div>
  );
}
