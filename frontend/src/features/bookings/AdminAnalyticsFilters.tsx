'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ROUTES } from '@/lib/nav';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';

export function AdminAnalyticsFilters({
  initialFrom,
  initialTo,
  initialProviderType,
}: {
  initialFrom: string;
  initialTo: string;
  initialProviderType: 'all' | 'airline' | 'hotel';
}) {
  const router = useRouter();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [providerType, setProviderType] = useState<'all' | 'airline' | 'hotel'>(
    initialProviderType,
  );
  const [dateError, setDateError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (from && to && from > to) {
      setDateError('"From" date cannot be after "To" date.');
      return;
    }
    setDateError(null);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (providerType !== 'all') params.set('providerType', providerType);
    const qs = params.toString();
    router.push(qs ? `${ROUTES.adminAnalytics}?${qs}` : ROUTES.adminAnalytics);
  };

  const handleReset = () => {
    setFrom('');
    setTo('');
    setProviderType('all');
    setDateError(null);
    router.push(ROUTES.adminAnalytics);
  };

  return (
    <Card>
      <form
        onSubmit={handleSubmit}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
      >
        <FormField
          label="From Date"
          htmlFor="analytics-from"
          error={dateError ?? undefined}
        >
          <Input
            id="analytics-from"
            type="date"
            value={from}
            hasError={Boolean(dateError)}
            onChange={(e) => setFrom(e.target.value)}
          />
        </FormField>

        <FormField label="To Date" htmlFor="analytics-to">
          <Input
            id="analytics-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </FormField>

        <FormField label="Provider Type" htmlFor="analytics-type">
          <Select
            id="analytics-type"
            value={providerType}
            onChange={(e) =>
              setProviderType(e.target.value as 'all' | 'airline' | 'hotel')
            }
          >
            <option value="all">All Providers</option>
            <option value="airline">Airlines Only</option>
            <option value="hotel">Hotels Only</option>
          </Select>
        </FormField>

        <div className="flex gap-2">
          <Button type="submit" variant="primary" className="flex-1">
            Apply
          </Button>
          <Button type="button" variant="secondary" onClick={handleReset}>
            Reset
          </Button>
        </div>
      </form>
    </Card>
  );
}