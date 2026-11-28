import { formatInTimeZone } from 'date-fns-tz';
import { ArrowRight, Clock3, Plane } from 'lucide-react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Money } from '@/components/ui/Money';
import { Pagination } from '@/components/ui/Pagination';
import { formatDuration } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import { CABINS, detailsQuery, withPage } from './search-query';
import type { FlightAirport, FlightLeg, FlightSearchPage } from './search-types';

const detailStyle =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const pageStyle =
  'inline-flex min-h-10 items-center justify-center rounded-lg border bg-surface px-3 text-sm font-medium text-primary hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

function detailsHref(
  flightId: string,
  query: string,
  selection: Parameters<typeof detailsQuery>[1],
) {
  const params = detailsQuery(query, selection);
  return ROUTES.flightDetail(encodeURIComponent(flightId)) + (params ? '?' + params : '');
}

function elapsed(leg: FlightLeg) {
  return (Date.parse(leg.arrivalTime) - Date.parse(leg.departureTime)) / 60_000;
}

function AirportTime({ airport, utc }: { airport: FlightAirport; utc: string }) {
  // The shared LocalDateTime stub prints UTC. Format in the airport's IANA zone
  // using the same UTC + zone inputs until the shared implementation is ready.
  return (
    <div className="min-w-0">
      <time dateTime={utc} className="block">
        <span className="text-xl font-semibold tabular-nums sm:text-2xl">
          {formatInTimeZone(utc, airport.timeZone, 'HH:mm')}
        </span>
        <span className="ml-1.5 text-xs text-muted">{airport.iataCode}</span>
        <span className="block text-xs text-muted">
          {formatInTimeZone(utc, airport.timeZone, "EEE, d MMM '·' zzz")}
        </span>
      </time>
      <span className="mt-1 block text-xs leading-normal text-muted">{airport.name}</span>
    </div>
  );
}

function LegSummary({
  leg,
  label,
  query,
  highlightedCabin,
}: {
  leg: FlightLeg;
  label?: string;
  query?: string;
  highlightedCabin?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {label && <span className="font-semibold text-primary">{label}</span>}
        <span className="font-medium">{leg.airline.name}</span>
        <span className="text-muted">{leg.flightNumber}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 sm:gap-5">
        <AirportTime airport={leg.departureAirport} utc={leg.departureTime} />
        <div className="flex flex-col items-center gap-1 pt-1 text-muted">
          <Plane aria-hidden="true" size={19} className="text-primary" />
          <span className="whitespace-nowrap text-xs">
            {formatDuration(Math.round(elapsed(leg)))}
          </span>
        </div>
        <div className="text-right">
          <AirportTime airport={leg.arrivalAirport} utc={leg.arrivalTime} />
        </div>
      </div>
      <ul aria-label={label ? label + ' cabins' : 'Available cabins'} className="mt-4 space-y-2">
        {leg.cabins.map((cabin) => (
          <li
            key={cabin.id}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${cabin.id === highlightedCabin ? 'border-border-strong bg-secondary' : 'bg-surface-muted'}`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-medium">{CABINS[cabin.cabinClass]}</span>
              <span className="text-xs text-muted">
                {cabin.availableSeats} {cabin.availableSeats === 1 ? 'seat' : 'seats'} available
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-semibold">
                <Money amount={cabin.price} currency={cabin.currency} />
                <span className="ml-1 text-xs font-normal text-muted">/ seat</span>
              </span>
              {query !== undefined && (
                <Link
                  prefetch={false}
                  href={detailsHref(leg.id, query, {
                    cabinId: cabin.id,
                    cabinClass: cabin.cabinClass,
                  })}
                  aria-label={`View ${CABINS[cabin.cabinClass]} on flight ${leg.flightNumber}`}
                  className="rounded px-1.5 py-1 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  View
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fare({
  amount,
  currency,
  roundTrip,
}: {
  amount: number;
  currency: string;
  roundTrip?: boolean;
}) {
  return (
    <div>
      <p className="text-lg font-semibold">
        <Money amount={amount} currency={currency} />
      </p>
      <p className="text-xs text-muted">
        {roundTrip ? 'Round trip per seated traveler' : 'Per seated traveler'}
      </p>
    </div>
  );
}

export function FlightResults({ result, query }: { result: FlightSearchPage; query: string }) {
  if (!result.data.length) {
    return (
      <Card className="text-center">
        <EmptyState
          title={result.total ? 'No flights on this page' : 'No flights found'}
          message={
            result.total
              ? 'Return to the first page to see the matches.'
              : 'Try a different route, date, cabin, or price range.'
          }
          action={
            result.total > 0 && (
              <Link
                href={ROUTES.flights + '?' + withPage(query, 1)}
                className={pageStyle + ' mt-3'}
              >
                First page
              </Link>
            )
          }
        />
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-4">
        {result.data.map((row) => {
          if ('outbound' in row) {
            const fare = row.searchFare;
            const minutes = row.durationMinutes ?? elapsed(row.outbound) + elapsed(row.return);
            const outboundCabin = row.outbound.cabins.find(
              ({ id }) => id === fare?.outboundCabinId,
            );
            const returnCabin = row.return.cabins.find(({ id }) => id === fare?.returnCabinId);
            const href = detailsHref(row.outbound.id, query, {
              cabinId: fare?.outboundCabinId,
              cabinClass:
                outboundCabin?.cabinClass === returnCabin?.cabinClass
                  ? outboundCabin?.cabinClass
                  : undefined,
              returnFlightId: row.return.id,
              returnCabinId: fare?.returnCabinId,
            });
            return (
              <article
                key={row.outbound.id + '-' + row.return.id}
                aria-label={row.outbound.flightNumber + ' and ' + row.return.flightNumber}
              >
                <Card>
                  <div className="grid gap-5 md:grid-cols-2 md:gap-8">
                    <LegSummary
                      leg={row.outbound}
                      label="Outbound"
                      highlightedCabin={fare?.outboundCabinId}
                    />
                    <LegSummary
                      leg={row.return}
                      label="Return"
                      highlightedCabin={fare?.returnCabinId}
                    />
                  </div>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      {fare && <Fare amount={fare.amount} currency={fare.currency} roundTrip />}
                      <p className="flex items-center gap-1.5 text-sm text-muted">
                        <Clock3 aria-hidden="true" size={16} />{' '}
                        {formatDuration(Math.round(minutes))} total flight time
                      </p>
                    </div>
                    <Link className={detailStyle} href={href} prefetch={false}>
                      View trip <ArrowRight aria-hidden="true" size={16} />
                    </Link>
                  </div>
                </Card>
              </article>
            );
          }
          const fare = row.searchFare;
          const selectedCabin = row.cabins.find((cabin) => cabin.id === fare?.cabinId);
          return (
            <article key={row.id} aria-label={row.flightNumber}>
              <Card>
                <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_12rem]">
                  <LegSummary leg={row} query={query} highlightedCabin={fare?.cabinId} />
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 md:flex-col md:items-end md:justify-center md:border-l md:border-t-0 md:pl-4 md:pt-0 md:text-right">
                    {fare && <Fare amount={fare.amount} currency={fare.currency} />}
                    <Link
                      className={detailStyle}
                      prefetch={false}
                      href={detailsHref(row.id, query, {
                        cabinId: selectedCabin?.id,
                        cabinClass: selectedCabin?.cabinClass,
                      })}
                    >
                      View flight <ArrowRight aria-hidden="true" size={16} />
                    </Link>
                  </div>
                </div>
              </Card>
            </article>
          );
        })}
      </div>
      {result.totalPages > 1 && (
        <nav
          aria-label="Flight result pages"
          className="flex flex-wrap items-center justify-center gap-4 text-sm text-muted"
        >
          {result.page > 1 && (
            <Link
              className={pageStyle}
              href={ROUTES.flights + '?' + withPage(query, result.page - 1)}
              rel="prev"
            >
              Previous
            </Link>
          )}
          <Pagination page={result.page} totalPages={result.totalPages} />
          {result.page < result.totalPages && (
            <Link
              className={pageStyle}
              href={ROUTES.flights + '?' + withPage(query, result.page + 1)}
              rel="next"
            >
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
