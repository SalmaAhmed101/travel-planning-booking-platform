import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { loginHref } from '@/lib/auth-redirect';
import { sget, sgetRaw } from '@/features/itineraries/server';
import { errMessage } from '@/features/itineraries/errors';
import { normalizeItinerary, normalizeSummary } from '@/features/itineraries/contract';
import { countryName } from '@/features/itineraries/grouping';
import { Badge, Button } from '@/features/itineraries/ui';
import { BudgetSummaryPanel } from '@/features/itineraries/BudgetSummaryPanel';
import { DeleteItineraryButton } from '@/features/itineraries/DeleteItineraryButton';
import type { BudgetSummary } from '@/features/itineraries/types';

// Rendering: Dynamic SSR (private, per-user — never cached)
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Itinerary', robots: { index: false } };

export default async function ItineraryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSession();
  if (!user) redirect(loginHref(`/itineraries/${id}`));

  const it = normalizeItinerary(await sget<unknown>(`/itineraries/${id}`, `/itineraries/${id}`));
  const currency = user.preferredCurrency || 'USD';

  // The summary can fail on its own (FX provider down). The page must still render (ITN-18).
  let summary: BudgetSummary | null = null;
  let summaryError: string | null = null;
  try {
    summary = normalizeSummary(await sgetRaw<unknown>(`/itineraries/${id}/budget-summary?currency=${encodeURIComponent(currency)}`));
  } catch (e) {
    summaryError = errMessage(e, 'Exchange rates are unavailable right now.');
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <header className="space-y-3">
        <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
          <Link href="/itineraries" className="hover:underline">My itineraries</Link> / {it.title}
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{it.title}</h1>
          <div className="flex flex-wrap gap-2">
            <Link href={`/itineraries/${it.id}/edit`}><Button type="button">Edit</Button></Link>
            <Link href={`/itineraries/${it.id}/hotels`}><Button type="button">Find hotels</Button></Link>
            <Link href={`/itineraries/${it.id}/flights`}><Button type="button">Find flights</Button></Link>
            <DeleteItineraryButton id={it.id} title={it.title} />
          </div>
        </div>
        <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
          <Badge>{it.visibility === 'public' ? 'Public' : 'Private'}</Badge>
          {it.hidden && <Badge>Hidden</Badge>}
          <span>{it.countries.map(countryName).join(', ')}</span>
          <span>· starts {it.startDate}</span>
          <span>· {it.days.length} day{it.days.length === 1 ? '' : 's'}</span>
        </p>
        {it.hidden && <p className="text-sm">An administrator hid this itinerary from other users. Only you can see it.</p>}
        {it.clonedFrom && <p className="text-sm text-gray-600">Cloned from <strong>{it.clonedFrom.name}</strong></p>}
      </header>

      <BudgetSummaryPanel itinerary={it} initialSummary={summary} initialError={summaryError} initialCurrency={currency} />

      {it.transportCosts.length > 0 && (
        <section aria-label="Transport between cities" className="space-y-2">
          <h2 className="text-lg font-semibold">Transport between cities</h2>
          <ul className="space-y-1 text-sm">
            {it.transportCosts.map((t) => (
              <li key={t.id}>{t.mode}: {t.fromCity} → {t.toCity} · <strong>{t.amount} {t.currency}</strong></li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
