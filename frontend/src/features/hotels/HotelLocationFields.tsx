// Owner: M4 (Req: HTL-01) - country and city dropdowns loaded from the reference-data endpoints
'use client';

import { useEffect, useState } from 'react';
import { Select } from '@/components/ui/Select';
import { apiFetch } from '@/lib/api';

type Country = { code: string; name: string };
type City = { city_id: string; name: string; country_code: string };

export function HotelCountrySelect({
  value,
  onChange,
  hasError,
}: {
  value: string;
  onChange: (val: string) => void;
  hasError?: boolean;
}) {
  const [countries, setCountries] = useState<Country[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    apiFetch<Country[]>('/api/countries')
      .then((list) => live && setCountries([...list].sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <Select
        id="country_code"
        value={value}
        hasError={hasError}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Select country...</option>
        {countries.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </Select>
      {failed && <p className="mt-1 text-xs text-danger">Could not load the countries. Reload the page.</p>}
    </>
  );
}

export function HotelCitySelect({
  value,
  onChange,
  country,
  hasError,
}: {
  value: string;
  onChange: (val: string) => void;
  country?: string;
  hasError?: boolean;
}) {
  const [cities, setCities] = useState<City[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    apiFetch<City[]>('/api/cities')
      .then((list) => live && setCities([...list].sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const options = country ? cities.filter((c) => c.country_code === country) : [];

  return (
    <>
      <Select
        id="city_id"
        value={value}
        hasError={hasError}
        disabled={!country}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{country ? 'Select city...' : 'Choose a country first'}</option>
        {options.map((c) => (
          <option key={c.city_id} value={c.city_id}>
            {c.name}
          </option>
        ))}
      </Select>
      {failed && <p className="mt-1 text-xs text-danger">Could not load the cities. Reload the page.</p>}
    </>
  );
}
