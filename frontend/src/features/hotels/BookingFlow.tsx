// Owner: M4 (Req: HTL-16, HTL-18)
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Money } from '@/components/ui/Money';
import { ErrorState, Loading } from '@/components/ui/feedback';
import { useToast } from '@/components/ui/toast';
import {
  AvailableRoom,
  AvailableRoomsResponse,
  HotelDetails,
} from './details-types';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const OBJECT_ID = /^[a-f0-9]{24}$/i;

interface RoomGuests {
  adults: string;
  ages: string[];
}

interface HoldResponse {
  bookingId: string;
  expiresAt: string;
  totalPrice: number;
}

function initialGuests(
  rooms: AvailableRoom[],
  guests?: number,
): Record<string, RoomGuests> {
  let left = guests && guests > 0 ? guests : rooms.length;
  const out: Record<string, RoomGuests> = {};
  rooms.forEach((room, i) => {
    const roomsLeft = rooms.length - i;
    const share = Math.min(room.maxOccupancy, Math.max(1, Math.ceil(left / roomsLeft)));
    out[room.roomId] = { adults: String(share), ages: [] };
    left -= share;
  });
  return out;
}

function describeGuests(g: RoomGuests): string {
  const adults = Number(g.adults);
  const parts = [`${adults} ${adults === 1 ? 'adult' : 'adults'}`];
  if (g.ages.length > 0) {
    parts.push(
      `${g.ages.length} ${g.ages.length === 1 ? 'child' : 'children'} (age ${g.ages.join(', ')})`,
    );
  }
  return parts.join(', ');
}

export function BookingFlow({
  hotelId,
  checkIn,
  checkOut,
  roomIds,
  guests,
}: {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  roomIds: string;
  guests: string;
}) {
  const router = useRouter();
  const toast = useToast();

  const ids = useMemo(
    () => Array.from(new Set(roomIds.split(',').map((s) => s.trim()).filter(Boolean))),
    [roomIds],
  );
  const paramsValid =
    OBJECT_ID.test(hotelId) &&
    DATE.test(checkIn) &&
    DATE.test(checkOut) &&
    ids.length > 0 &&
    ids.every((x) => OBJECT_ID.test(x));

  const backQuery = new URLSearchParams({ checkIn, checkOut });
  if (guests) backQuery.set('guests', guests);
  const backHref = `/hotels/${hotelId}?${backQuery.toString()}`;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hotel, setHotel] = useState<HotelDetails | null>(null);
  const [rooms, setRooms] = useState<AvailableRoom[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [nights, setNights] = useState(0);

  const [form, setForm] = useState<Record<string, RoomGuests>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<'guests' | 'summary'>('guests');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  // guests must be signed in: send them to /login and bring them back here
  useEffect(() => {
    apiFetch('/api/auth/me').catch((err) => {
      if (err instanceof ApiError && err.status === 401) {
        router.replace(loginHref());
      }
    });
  }, [router]);

  const load = useCallback(async () => {
    if (!paramsValid) return;
    setLoading(true);
    setLoadError(null);
    try {
      const qs = new URLSearchParams({ checkIn, checkOut, limit: '50' });
      const [h, available] = await Promise.all([
        apiFetch<HotelDetails>(`/api/hotels/${hotelId}`),
        apiFetch<AvailableRoomsResponse>(
          `/api/hotels/${hotelId}/rooms/available?${qs.toString()}`,
        ),
      ]);
      const chosen = ids
        .map((id) => available.data.find((r) => r.roomId === id))
        .filter((r): r is AvailableRoom => !!r);
      setHotel(h);
      setNights(available.nights);
      setUnavailable(chosen.length !== ids.length);
      setRooms(chosen);
      setForm(initialGuests(chosen, Number.parseInt(guests, 10) || undefined));
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 404
          ? 'This hotel could not be found.'
          : err instanceof ApiError
            ? err.message
            : 'Could not load the booking details.',
      );
    } finally {
      setLoading(false);
    }
  }, [paramsValid, hotelId, checkIn, checkOut, ids, guests]);

  useEffect(() => {
    load();
  }, [load]);

  const total = Math.round(rooms.reduce((s, r) => s + r.totalPrice, 0) * 100) / 100;

  const update = (roomId: string, patch: Partial<RoomGuests>) =>
    setForm((cur) => ({ ...cur, [roomId]: { ...cur[roomId], ...patch } }));

  const guestCount = (roomId: string) => {
    const g = form[roomId];
    return g ? (Number(g.adults) || 0) + g.ages.length : 0;
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    for (const room of rooms) {
      const g = form[room.roomId];
      const adults = Number(g.adults);
      if (g.adults === '' || !Number.isInteger(adults) || adults < 1 || adults > 20) {
        next[`${room.roomId}.adults`] = 'Each room needs at least 1 adult';
      }
      g.ages.forEach((age, i) => {
        const n = Number(age);
        if (age === '' || !Number.isInteger(n) || n < 0 || n > 17) {
          next[`${room.roomId}.age.${i}`] = 'Age must be 0 to 17';
        }
      });
      if ((adults || 0) + g.ages.length > room.maxOccupancy) {
        next[`${room.roomId}.occupancy`] = `Room ${room.roomNumber} allows at most ${room.maxOccupancy} guests`;
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const review = () => {
    if (validate()) setStep('summary');
  };

  const proceed = async () => {
    setSubmitting(true);
    setSubmitError(null);
    setConflict(false);
    try {
      const hold = await apiFetch<HoldResponse>('/api/hotel-bookings', {
        method: 'POST',
        json: {
          hotelId,
          checkIn,
          checkOut,
          rooms: rooms.map((r) => ({
            roomId: r.roomId,
            adults: Number(form[r.roomId].adults),
            childrenAges: form[r.roomId].ages.map(Number),
          })),
        },
      });
      router.push(`/checkout/hotel/${hold.bookingId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(loginHref());
        return;
      }
      const message = err instanceof ApiError ? err.message : 'Could not hold the rooms.';
      if (err instanceof ApiError && err.status === 409) setConflict(true);
      setSubmitError(message);
      toast.error(message);
      setSubmitting(false);
    }
  };

  if (!paramsValid) {
    return (
      <EmptyState
        title="Choose your rooms first"
        message="We need your dates and at least one room to start a booking."
        action={
          <Link href={`/hotels/${OBJECT_ID.test(hotelId) ? hotelId : ''}`} className="text-sm font-medium text-primary hover:underline">
            Back to the hotel
          </Link>
        }
      />
    );
  }
  if (loading) return <Loading label="Loading your booking..." />;
  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  if (!hotel) return null;

  if (unavailable || rooms.length === 0) {
    return (
      <EmptyState
        title="Some rooms are no longer available"
        message="Someone may have just booked them. Please choose your rooms again."
        action={
          <Link href={backHref} className="text-sm font-medium text-primary hover:underline">
            Choose rooms again
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-1">
        <p className="text-sm text-muted">
          <Link href={backHref} className="hover:underline">
            ← Back to {hotel.name}
          </Link>
        </p>
        <h1 className="text-2xl font-semibold text-foreground">Book your stay</h1>
        <p className="text-sm text-muted">
          {hotel.name} · {formatDate(checkIn)} to {formatDate(checkOut)} · {nights}{' '}
          {nights === 1 ? 'night' : 'nights'}
        </p>
        <ol className="flex gap-2 pt-1 text-xs">
          <li>
            <Badge variant={step === 'guests' ? 'primary' : 'neutral'}>1 Guests</Badge>
          </li>
          <li>
            <Badge variant={step === 'summary' ? 'primary' : 'neutral'}>2 Summary</Badge>
          </li>
        </ol>
      </header>

      {submitError && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <p>{submitError}</p>
          {conflict && (
            <Link href={backHref} className="font-medium underline">
              Choose other rooms
            </Link>
          )}
        </div>
      )}

      {step === 'guests' && (
        <div className="space-y-4">
          {rooms.map((room) => {
            const g = form[room.roomId];
            const count = guestCount(room.roomId);
            return (
              <Card key={room.roomId} className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-foreground">
                      {room.type} · Room {room.roomNumber}
                    </h2>
                    <p className="text-sm text-muted">
                      {room.beds} {room.beds === 1 ? 'bed' : 'beds'} · up to {room.maxOccupancy}{' '}
                      guests
                    </p>
                  </div>
                  <p className="text-sm text-secondary-foreground">
                    <Money amount={room.pricePerNight} /> / night
                  </p>
                </div>

                <FormField
                  label="Adults"
                  htmlFor={`adults-${room.roomId}`}
                  error={errors[`${room.roomId}.adults`]}
                  className="max-w-[10rem]"
                >
                  <Input
                    id={`adults-${room.roomId}`}
                    type="number"
                    min={1}
                    max={20}
                    value={g.adults}
                    hasError={!!errors[`${room.roomId}.adults`]}
                    onChange={(e) => update(room.roomId, { adults: e.target.value })}
                  />
                </FormField>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Children (ages 0 to 17)</p>
                  {g.ages.length === 0 && (
                    <p className="text-sm text-muted">No children in this room.</p>
                  )}
                  {g.ages.map((age, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <FormField
                        label={`Child ${i + 1} age`}
                        htmlFor={`age-${room.roomId}-${i}`}
                        error={errors[`${room.roomId}.age.${i}`]}
                        className="max-w-[10rem]"
                      >
                        <Input
                          id={`age-${room.roomId}-${i}`}
                          type="number"
                          min={0}
                          max={17}
                          value={age}
                          hasError={!!errors[`${room.roomId}.age.${i}`]}
                          onChange={(e) =>
                            update(room.roomId, {
                              ages: g.ages.map((a, idx) => (idx === i ? e.target.value : a)),
                            })
                          }
                        />
                      </FormField>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-7"
                        aria-label={`Remove child ${i + 1}`}
                        onClick={() =>
                          update(room.roomId, { ages: g.ages.filter((_, idx) => idx !== i) })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={count >= room.maxOccupancy}
                    onClick={() => update(room.roomId, { ages: [...g.ages, ''] })}
                  >
                    Add a child
                  </Button>
                </div>

                <p
                  className={`text-sm ${
                    errors[`${room.roomId}.occupancy`] ? 'font-medium text-danger' : 'text-muted'
                  }`}
                  role={errors[`${room.roomId}.occupancy`] ? 'alert' : undefined}
                >
                  {errors[`${room.roomId}.occupancy`] ??
                    `${count} of ${room.maxOccupancy} guests`}
                </p>
              </Card>
            );
          })}

          <div className="flex justify-end">
            <Button size="lg" onClick={review}>
              Review booking
            </Button>
          </div>
        </div>
      )}

      {step === 'summary' && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <h2 className="font-semibold text-foreground">Your booking</h2>
            <ul className="divide-y divide-border">
              {rooms.map((room) => (
                <li key={room.roomId} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium text-foreground">
                      {room.type} · Room {room.roomNumber}
                    </p>
                    <p className="text-muted">{describeGuests(form[room.roomId])}</p>
                    <p className="text-muted">
                      <Money amount={room.pricePerNight} /> × {nights}{' '}
                      {nights === 1 ? 'night' : 'nights'}
                    </p>
                  </div>
                  <p className="font-medium text-foreground">
                    <Money amount={room.totalPrice} />
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <p className="font-semibold text-foreground">Total</p>
              <p className="text-lg font-semibold text-foreground">
                <Money amount={total} />
              </p>
            </div>
            <p className="text-xs text-muted">
              Your rooms are held for 10 minutes while you complete the payment.
            </p>
          </Card>

          <div className="flex flex-wrap justify-between gap-3">
            <Button variant="secondary" disabled={submitting} onClick={() => setStep('guests')}>
              Edit guests
            </Button>
            <Button size="lg" loading={submitting} onClick={proceed}>
              Proceed to payment
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
