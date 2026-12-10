'use client';
/** ITN-14 summary by category and day + ITN-18 display-currency selector, rate date, fallback notice. */
import { useState } from 'react';
import { Button, Card, CurrencySelect, ErrorState } from './ui';
import { itineraryApi } from './api';
import { errMessage } from './errors';
import { CityGroups } from './CityGroups';
import { groupDays } from './grouping';
import { CATEGORY_LABEL, type BudgetSummary, type Itinerary } from './types';

export function BudgetSummaryPanel({ itinerary, initialSummary, initialError, initialCurrency }: {
  itinerary: Itinerary; initialSummary: BudgetSummary | null; initialError: string | null; initialCurrency: string;
}) {
  const [currency, setCurrency] = useState(initialCurrency);
  const [summary, setSummary] = useState<BudgetSummary | null>(initialSummary);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);

  async function load(next: string) {
    setLoading(true);
    setError(null);
    try {
      setSummary(await itineraryApi.summary(itinerary.id, next));
    } catch (e) {
      setError(errMessage(e, 'Exchange rates are unavailable right now.'));
    } finally {
      setLoading(false);
    }
  }

  const groups = groupDays(itinerary.days);

  return (
    <div className="space-y-8">
      <Card className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Budget summary</h2>
          <label className="flex items-center gap-2 text-sm">
            <span>Display currency</span>
            <CurrencySelect value={currency} onChange={(c: string) => { setCurrency(c); void load(c); }} />
          </label>
        </div>

        {loading && <p className="text-sm text-gray-500" aria-live="polite">Converting…</p>}
        {error && <ErrorState message={error} onRetry={() => load(currency)} />}

        {summary && !error && (
          <>
            {(summary.stale || !summary.complete) && (
              <p role="status" className="rounded border border-yellow-300 bg-yellow-50 p-2 text-sm">
                {summary.stale ? 'Live exchange rates were unavailable, so the most recent saved rates were used. ' : ''}
                {!summary.complete ? 'Some amounts could not be converted and are not included in the total.' : ''}
              </p>
            )}
            {summary.warnings.map((w) => <p key={w} role="status" className="text-sm text-yellow-800">{w}</p>)}
            <p className="text-3xl font-bold">{summary.total.toFixed(2)} <span className="text-lg font-medium">{summary.currency}</span></p>
            {summary.rateDate && <p className="text-xs text-gray-500">Exchange rates as of {summary.rateDate}</p>}

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="mb-2 font-semibold">By category</h3>
                <table className="w-full text-sm">
                  <tbody>
                    {summary.byCategory.map((c) => (
                      <tr key={c.category} className="border-b border-gray-100">
                        <th scope="row" className="py-1 text-left font-normal">{CATEGORY_LABEL[c.category]}</th>
                        <td className="py-1 text-right">{c.total.toFixed(2)} {summary.currency}</td>
                      </tr>
                    ))}
                    <tr>
                      <th scope="row" className="py-1 text-left font-normal">Transport between cities</th>
                      <td className="py-1 text-right">{summary.transportTotal.toFixed(2)} {summary.currency}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div>
                <h3 className="mb-2 font-semibold">By day</h3>
                {summary.byDay.length === 0 ? <p className="text-sm text-gray-500">No daily costs yet.</p> : (
                  <table className="w-full text-sm">
                    <tbody>
                      {summary.byDay.map((d, i) => (
                        <tr key={d.dayId || i} className="border-b border-gray-100">
                          <th scope="row" className="py-1 text-left font-normal">Day {d.dayNumber}</th>
                          <td className="py-1 text-right">{d.total.toFixed(2)} {summary.currency}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}
        {!summary && !error && !loading && <Button type="button" onClick={() => load(currency)}>Load budget summary</Button>}
      </Card>

      <section aria-label="Itinerary by city">
        <h2 className="mb-3 text-lg font-semibold">Itinerary by city</h2>
        {itinerary.days.length === 0
          ? <p className="text-sm text-gray-500">No days yet. Use Edit to add days.</p>
          : <CityGroups groups={groups} summary={error ? null : summary} />}
      </section>
    </div>
  );
}
