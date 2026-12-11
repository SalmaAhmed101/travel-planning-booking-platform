// Owner: M7 (Req: GEN-12). Single or multi-country picker from /api/countries.
'use client';

import { useEffect, useState } from 'react';
import { Select } from '@/components/ui/Select';
import { loadCountries, type ReferenceCountry } from './ref-cache';

export function CountrySelect({
  value,
  onChange,
  multiple,
}: {
  value: string | string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange: (val: any) => void;
  multiple?: boolean;
}) {
  const [countries, setCountries] = useState<ReferenceCountry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    loadCountries()
      .then((data) => {
        if (active) {
          setCountries(data);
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

  if (multiple) {
    const selected = Array.isArray(value) ? value : value ? [value] : [];

    const toggle = (code: string) => {
      const next = selected.includes(code)
        ? selected.filter((c) => c !== code)
        : [...selected, code];
      onChange(next);
    };

    return (
      <div
        role="group"
        aria-label="Select countries"
        className="rounded-lg border border-border bg-surface p-2"
      >
        {loading ? (
          <p className="px-1 py-1 text-xs text-muted">Loading countries...</p>
        ) : error ? (
          <p className="px-1 py-1 text-xs text-danger">
            Could not load countries.
          </p>
        ) : (
          <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {countries.map((c) => {
              const checked = selected.includes(c.code);
              return (
                <label
                  key={c.code}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm text-foreground hover:bg-surface-muted"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(c.code)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span className="truncate">
                    {c.name} ({c.code})
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const singleValue = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');

  return (
    <Select
      value={singleValue}
      onChange={(e) => onChange(e.target.value)}
      hasError={error}
      disabled={loading}
    >
      <option value="">
        {loading
          ? 'Loading countries...'
          : error
            ? 'Could not load countries'
            : 'Select country...'}
      </option>
      {countries.map((c) => (
        <option key={c.code} value={c.code}>
          {c.name} ({c.code})
        </option>
      ))}
    </Select>
  );
}