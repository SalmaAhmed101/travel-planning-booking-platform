// Owner: M7 (Req: GEN-12). Supported currency picker from /api/currencies.
'use client';

import { useEffect, useState } from 'react';
import { Select } from '@/components/ui/Select';
import { loadCurrencies } from './ref-cache';

export function CurrencySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [currencies, setCurrencies] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    loadCurrencies()
      .then((data) => {
        if (active) {
          setCurrencies(data);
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

  return (
    <Select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      hasError={error}
      disabled={loading}
    >
      <option value="">
        {loading
          ? 'Loading currencies...'
          : error
            ? 'Could not load currencies'
            : 'Select currency...'}
      </option>
      {currencies.map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
    </Select>
  );
}