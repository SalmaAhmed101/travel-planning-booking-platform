import type { Metadata } from 'next';
import Link from 'next/link';
import { sget } from '@/features/itineraries/server';
import { normalizeItinerary } from '@/features/itineraries/contract';
import { countryName, groupDays } from '@/features/itineraries/grouping';
import { Badge } from '@/features/itineraries/ui';
import { CityGroups } from '@/features/itineraries/CityGroups';
import { ViewerActions } from '@/features/itineraries/ViewerActions';

// Rendering: ISR (description section 9: public itinerary detail). No cookies are sent
// (auth: false + revalidate) so one cached copy serves every visitor; viewer-specific
// buttons are a client component (ViewerActions).
export const revalidate = 60;

// Empty list = "generate nothing at build time, build each page on first visit, then revalidate every 60 s".
// This is what makes the route ISR (●) instead of fully dynamic (ƒ).
export async function generateStaticParams() {
  return [];
}

const load = (id: string) =>
  sget<unknown>(`/itineraries/public/${id}`, `/explore/itineraries/${id}`, { revalidate: 60, auth: false }).then(normalizeItinerary);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const it = await load(id);
    const where = it.countries.map(countryName).join(', ');
    return {
      title: `${it.title} — ${it.days.length}-day itinerary`,
      description: `${it.days.length}-day trip${where ? ` through ${where}` : ''}${it.author ? ` by ${it.author.name}` : ''}. View the plan and clone it.`,
      openGraph: { title: it.title, type: 'article' },
    };
  } catch {
    return { title: 'Itinerary' };
  }
}

export default async function PublicItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const it = await load(id); // 404 -> not-found.tsx via guard()
  const groups = groupDays(it.days);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
        <Link href="/explore/itineraries" className="hover:underline">Explore</Link> / {it.title}
      </nav>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{it.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
          <Badge>Public</Badge>
          <span>{it.countries.map(countryName).join(', ')}</span>
          <span>· starts {it.startDate}</span>
          <span>· {it.days.length} day{it.days.length === 1 ? '' : 's'}</span>
        </p>
        {it.author && (
          <p className="text-sm">
            By{' '}
            {it.author.id
              ? <Link href={`/authors/${it.author.id}`} className="font-medium underline">{it.author.name}</Link>
              : <strong>{it.author.name}</strong>}
          </p>
        )}
        {it.clonedFrom && <p className="text-sm text-gray-600">Cloned from <strong>{it.clonedFrom.name}</strong></p>}
      </header>

      <ViewerActions id={it.id} authorId={it.author?.id ?? null} />

      {groups.length === 0
        ? <p className="text-sm text-gray-500">The author has not added any days yet.</p>
        : <CityGroups groups={groups} />}
    </main>
  );
}
