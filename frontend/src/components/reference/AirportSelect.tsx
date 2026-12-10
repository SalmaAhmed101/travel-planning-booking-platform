// Owner: M7 (Req: GEN-12, FLT-02). Airport picker showing IATA, name, city and country.
'use client';

import { useEffect, useMemo, useState } from 'react';
import { Select } from '@/components/ui/Select';
import {
  loadAirports,
  loadCities,
  type ReferenceAirport,
  type ReferenceCity,
} from './ref-cache';

export function AirportSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [airports, setAirports] = useState<ReferenceAirport[]>([]);
  const [cities, setCities] = useState<ReferenceCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([loadAirports(), loadCities().catch(() => [] as ReferenceCity[])])
      .then(([airportList, cityList]) => {
        if (active) {
          setAirports(airportList);
          setCities(cityList);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cityNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cities) map.set(c.city_id, c.name);
    return map;
  }, [cities]);

  const validValue =
    loading || airports.some((a) => a.iata_code === value) ? (value ?? '') : '';

  return (
    <Select
      value={validValue}
      onChange={(e) => onChange(e.target.value)}
      hasError={error}
      disabled={loading}
    >
      <option value="">
        {loading
          ? 'Loading airports...'
          : error
            ? 'Could not load airports'
            : 'Select airport...'}
      </option>
      {airports.map((a) => {
        const cityLabel = cityNameById.get(a.city_id) ?? a.city_id;
        return (
          <option key={a.iata_code} value={a.iata_code}>
            {a.iata_code} — {a.name} ({cityLabel}, {a.country_code})
          </option>
        );
      })}
    </Select>
  );
}