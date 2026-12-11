// Owner: M7 (Req: GEN-12). City picker from /api/cities, optionally narrowed by country code.
'use client';

import { useEffect, useMemo, useState } from 'react';
import { Select } from '@/components/ui/Select';
import { loadCities, type ReferenceCity } from './ref-cache';

export function CitySelect({
  value,
  onChange,
  country,
}: {
  value: string;
  onChange: (val: string) => void;
  country?: string;
}) {
  const [cities, setCities] = useState<ReferenceCity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    loadCities()
      .then((data) => {
        if (active) {
          setCities(data);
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

  const filtered = useMemo(() => {
    if (!country) return cities;
    return cities.filter((c) => c.country_code === country);
  }, [cities, country]);

  return (
    <Select
      data-country={country}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      hasError={error}
      disabled={loading}
    >
      <option value="">
        {loading
          ? 'Loading cities...'
          : error
            ? 'Could not load cities'
            : 'Select city...'}
      </option>
      {filtered.map((c) => (
        <option key={c.city_id} value={c.city_id}>
          {country ? c.name : `${c.name} (${c.country_code})`}
        </option>
      ))}
    </Select>
  );
}