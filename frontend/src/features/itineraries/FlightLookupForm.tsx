'use client';
/** ITN-26: origin airport, one-way / round-trip with default dates from the itinerary, passengers, cabin. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AirportSelect, Button, FormField, Input, Select } from './ui';

const CABINS = [
  { value: '', label: 'Any cabin' },
  { value: 'ECONOMY', label: 'Economy' },
  { value: 'PREMIUM_ECONOMY', label: 'Premium Economy' },
  { value: 'BUSINESS', label: 'Business' },
  { value: 'FIRST', label: 'First' },
];
export type FlightLookupDefaults = {
  origin: string; tripType: 'one-way' | 'round-trip'; departDate: string; returnDate: string;
  adults: number; children: number; infants: number; cabin: string;
};

export function FlightLookupForm({ itineraryId, defaults }: { itineraryId: string; defaults: FlightLookupDefaults }) {
  const router = useRouter();
  const [v, setV] = useState(defaults);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FlightLookupDefaults>(k: K, val: FlightLookupDefaults[K]) => setV((p) => ({ ...p, [k]: val }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!v.origin) return setError('Choose the airport you depart from.');
    if (!v.departDate) return setError('Choose a departure date.');
    if (v.tripType === 'round-trip') {
      if (!v.returnDate) return setError('Choose a return date.');
      if (v.returnDate < v.departDate) return setError('The return date cannot be before the departure date.');
    }
    if (v.adults < 1) return setError('At least 1 adult is required.');
    if (v.infants > v.adults) return setError('Each infant must travel with an adult (infants ≤ adults).');
    if (v.adults + v.children + v.infants > 9) return setError('A booking can have at most 9 passengers.');
    setError(null);
    const p = new URLSearchParams({
      origin: v.origin, tripType: v.tripType, departDate: v.departDate,
      adults: String(v.adults), children: String(v.children), infants: String(v.infants), searched: '1',
    });
    if (v.tripType === 'round-trip') p.set('returnDate', v.returnDate);
    if (v.cabin) p.set('cabin', v.cabin);
    router.push(`/itineraries/${itineraryId}/flights?${p}`);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <FormField label="From (airport)"><AirportSelect value={v.origin} onChange={(a: string) => set('origin', a)} /></FormField>
      <FormField label="Trip type">
        <Select value={v.tripType} onChange={(e) => set('tripType', e.target.value as 'one-way' | 'round-trip')}>
          <option value="round-trip">Round trip</option>
          <option value="one-way">One way</option>
        </Select>
      </FormField>
      <FormField label="Cabin">
        <Select value={v.cabin} onChange={(e) => set('cabin', e.target.value)}>
         {CABINS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
      </FormField>
      <FormField label="Departure"><Input type="date" value={v.departDate} onChange={(e) => set('departDate', e.target.value)} /></FormField>
      {v.tripType === 'round-trip' && (
        <FormField label="Return"><Input type="date" value={v.returnDate} min={v.departDate || undefined} onChange={(e) => set('returnDate', e.target.value)} /></FormField>
      )}
      <FormField label="Adults"><Input type="number" min={1} max={9} value={v.adults} onChange={(e) => set('adults', Number(e.target.value))} /></FormField>
      <FormField label="Children (2–11)"><Input type="number" min={0} max={8} value={v.children} onChange={(e) => set('children', Number(e.target.value))} /></FormField>
      <FormField label="Infants (under 2)"><Input type="number" min={0} max={9} value={v.infants} onChange={(e) => set('infants', Number(e.target.value))} /></FormField>
      <div className="flex items-end"><Button type="submit">Search flights</Button></div>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2 lg:col-span-3">{error}</p>}
    </form>
  );
}
