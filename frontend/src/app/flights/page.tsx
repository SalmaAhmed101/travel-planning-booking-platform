import type { Metadata } from 'next';
import { FlightResults } from '@/features/flights/FlightResults';
import { FlightSearchError } from '@/features/flights/FlightSearchError';
import { FlightFiltersForm, FlightSearchForm } from '@/features/flights/FlightSearchForm';
import { loadAirports, loadFlightResults } from '@/features/flights/search-data';
import { readSearchParams, type SearchParams } from '@/features/flights/search-query';

export const metadata: Metadata = {
  title: 'Find flights | Safarny',
  description: 'Compare one-way and round-trip flights, fares, and available cabins.',
};

export default async function FlightsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const search = readSearchParams(await searchParams);
  const query = search.params.toString();
  const valid = Object.keys(search.errors).length === 0;
  const [reference, result] = await Promise.all([
    loadAirports(),
    search.attempted && valid ? loadFlightResults(query) : null,
  ]);
  const errors = { ...search.errors, ...result?.fields };

  return (
    <div className="space-y-6">
      <section aria-labelledby="flight-search-title">
        <div className="rounded-2xl bg-petrol bg-linear-to-r from-petrol to-primary px-6 pb-12 pt-8 text-primary-foreground sm:px-10 sm:pb-14 sm:pt-10">
          <h1
            id="flight-search-title"
            className="text-3xl font-semibold tracking-tight sm:text-5xl"
          >
            Find your flight
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-primary-foreground/85 sm:text-base">
            Compare one-way and round-trip fares, flight times, and available cabins.
          </p>
        </div>
        <div className="relative -mt-7 space-y-3 sm:mx-4">
          <FlightSearchForm
            key={query}
            query={query}
            values={search.values}
            errors={errors}
            airports={reference.airports}
            roundTrip={search.roundTrip}
          />
          {reference.error && <FlightSearchError message={reference.error} />}
        </div>
      </section>

      {search.attempted && (
        <section aria-labelledby="flight-results-title" className="space-y-4 sm:mx-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="flight-results-title" className="text-xl font-semibold">
              Flight results
            </h2>
            {result?.page && (
              <p className="text-sm text-muted">
                {result.page.total}{' '}
                {search.roundTrip
                  ? result.page.total === 1
                    ? 'trip'
                    : 'trips'
                  : result.page.total === 1
                    ? 'flight'
                    : 'flights'}
                <span className="ml-2">
                  {search.values.origin} {search.roundTrip ? '⇄' : '→'} {search.values.destination}
                </span>
              </p>
            )}
          </div>
          <FlightFiltersForm key={query} query={query} values={search.values} errors={errors} />
          {!valid && (
            <p role="status" className="text-sm text-muted">
              Check the highlighted search fields and submit again.
            </p>
          )}
          {result?.error && <FlightSearchError message={result.error} />}
          {result?.page && <FlightResults result={result.page} query={query} />}
        </section>
      )}
    </div>
  );
}
