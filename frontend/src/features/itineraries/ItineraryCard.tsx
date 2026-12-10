import Link from 'next/link';
import { Badge, Card } from './ui';
import type { Itinerary } from './types';
import { countryName } from './grouping';

export function VisibilityBadges({ it }: { it: Itinerary }) {
  return (
    <span className="inline-flex flex-wrap gap-2">
      <Badge>{it.visibility === 'public' ? 'Public' : 'Private'}</Badge>
      {it.hidden && <Badge>Hidden by admin</Badge>}
    </span>
  );
}

/** Used by /itineraries (mine) and /explore/itineraries (public). */
export function ItineraryCard({ it, href, showVisibility = true }: { it: Itinerary; href: string; showVisibility?: boolean }) {
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-semibold">
          <Link href={href} className="hover:underline">{it.title}</Link>
        </h2>
        {showVisibility && <VisibilityBadges it={it} />}
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-1 text-sm text-gray-600 sm:grid-cols-3">
        <div><dt className="inline font-medium">Countries: </dt><dd className="inline">{it.countries.map(countryName).join(', ') || '—'}</dd></div>
        <div><dt className="inline font-medium">Dates: </dt><dd className="inline">{it.startDate || '—'}{it.endDate ? ` → ${it.endDate}` : ''}</dd></div>
        <div><dt className="inline font-medium">Days: </dt><dd className="inline">{it.dayCount}</dd></div>
      </dl>
      {it.author && !showVisibility && (
        <p className="mt-2 text-sm text-gray-500">by {it.author.name}</p>
      )}
    </Card>
  );
}
