'use client';
/** ITN-25: pick a city group, guests, rooms (dates default from the group's days). */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, FormField, Input, Select } from './ui';
import type { CityGroup } from './types';
import { cityLabel } from './grouping';

export type HotelLookupDefaults = { group: number; checkIn: string; checkOut: string; guests: number; rooms: number };

export function HotelLookupForm({ itineraryId, groups, groupDates, defaults }: {
  itineraryId: string; groups: CityGroup[];
  groupDates: { checkIn: string; checkOut: string }[]; defaults: HotelLookupDefaults;
}) {
  const router = useRouter();
  const [group, setGroup] = useState(defaults.group);
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [guests, setGuests] = useState(defaults.guests);
  const [rooms, setRooms] = useState(defaults.rooms);
  const [error, setError] = useState<string | null>(null);

  function pick(i: number) {
    setGroup(i);
    setCheckIn(groupDates[i]?.checkIn ?? '');
    setCheckOut(groupDates[i]?.checkOut ?? '');
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkIn || !checkOut) return setError('Choose check-in and check-out dates.');
    if (checkOut <= checkIn) return setError('Check-out must be after check-in.');
    if (guests < 1) return setError('At least 1 guest is required.');
    if (rooms < 1) return setError('At least 1 room is required.');
    if (rooms > guests) return setError('You cannot book more rooms than guests.');
    setError(null);
    const p = new URLSearchParams({ group: String(group), checkIn, checkOut, guests: String(guests), rooms: String(rooms), searched: '1' });
    router.push(`/itineraries/${itineraryId}/hotels?${p}`);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <FormField label="City group">
        <Select value={group} onChange={(e) => pick(Number(e.target.value))}>
          {groups.map((g, i) => (
            <option key={g.key} value={i}>{cityLabel(g.city)} — day {g.firstDay}{g.lastDay !== g.firstDay ? `–${g.lastDay}` : ''}</option>
          ))}
        </Select>
      </FormField>
      <FormField label="Check-in"><Input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></FormField>
      <FormField label="Check-out"><Input type="date" value={checkOut} min={checkIn || undefined} onChange={(e) => setCheckOut(e.target.value)} /></FormField>
      <FormField label="Guests"><Input type="number" min={1} max={20} value={guests} onChange={(e) => setGuests(Number(e.target.value))} /></FormField>
      <FormField label="Rooms"><Input type="number" min={1} max={10} value={rooms} onChange={(e) => setRooms(Number(e.target.value))} /></FormField>
      <div className="flex items-end"><Button type="submit">Search hotels</Button></div>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2 lg:col-span-3">{error}</p>}
    </form>
  );
}
