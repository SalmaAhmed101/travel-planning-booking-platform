'use client';
/** ITN-21: keyword, duration, country / city. Writes the filters into the URL (SSR re-renders results). */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, CitySelect, CountrySelect, FormField, Input, Select } from './ui';
import { DURATION_OPTIONS } from './contract';

export function PublicSearchForm({ initial }: { initial: { q?: string; duration?: string; country?: string; city?: string } }) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q ?? '');
  const [duration, setDuration] = useState(initial.duration ?? '');
  const [country, setCountry] = useState(initial.country ?? '');
  const [city, setCity] = useState(initial.city ?? '');

  function go(e: React.FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (duration) p.set('duration', duration);
    if (country) p.set('country', country);
    if (city) p.set('city', city);
    router.push(`/explore/itineraries${p.toString() ? `?${p}` : ''}`); // page resets to 1
  }
  function clear() {
    setQ(''); setDuration(''); setCountry(''); setCity('');
    router.push('/explore/itineraries');
  }

  return (
    <form onSubmit={go} role="search" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <FormField label="Keyword">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. food tour" />
      </FormField>
      <FormField label="Duration">
        <Select value={duration} onChange={(e) => setDuration(e.target.value)}>
          {DURATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
      </FormField>
      <FormField label="Country">
        <CountrySelect value={country} onChange={(v: string) => { setCountry(v); setCity(''); }} />
      </FormField>
      <FormField label="City">
        <CitySelect value={city} onChange={setCity} country={country || undefined} />
      </FormField>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit">Search</Button>
        <Button type="button" onClick={clear}>Clear filters</Button>
      </div>
    </form>
  );
}
