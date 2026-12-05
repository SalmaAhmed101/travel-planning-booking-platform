'use client';

import React from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ROUTES } from '@/lib/nav';

const FILTERS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
] as const;

export function BookingsListNav({
  activeTab,
  activeFilter,
}: {
  activeTab: 'flights' | 'hotels';
  activeFilter: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex gap-2 border-b border-border">
        <Link
          href={`${ROUTES.bookings}?tab=flights&filter=${activeFilter}&page=1`}
          className={clsx(
            'border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
            activeTab === 'flights'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-foreground',
          )}
        >
          Flight Bookings
        </Link>
        <Link
          href={`${ROUTES.bookings}?tab=hotels&filter=${activeFilter}&page=1`}
          className={clsx(
            'border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
            activeTab === 'hotels'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-foreground',
          )}
        >
          Hotel Reservations
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const selected = activeFilter === f.id;
          return (
            <Link
              key={f.id}
              href={`${ROUTES.bookings}?tab=${activeTab}&filter=${f.id}&page=1`}
              className={clsx(
                'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                selected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface text-muted hover:bg-surface-muted hover:text-foreground',
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}