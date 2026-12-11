import { ArrowLeft, ArrowRight, BriefcaseBusiness, Clock3, Plane } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import { loginHref } from '@/lib/auth-redirect';
import { formatDuration } from '@/lib/format';
import { ROUTES } from '@/lib/nav';
import type { DetailsCabin, FlightDetails } from './details-data';
import { bookingQuery, cabinCanFit, type DetailsSelection } from './details-selection';
import { CABINS } from './search-query';
import type { FlightAirport } from './search-types';

export function BackToFlights() {
  return (
    <Link
      href={ROUTES.flights}
      className="inline-flex min-h-10 items-center gap-2 self-start rounded text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Back to flight search
    </Link>
  );
}

function ScheduleStop({
  label,
  airport,
  utc,
}: {
  label: string;
  airport: FlightAirport;
  utc: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-petrol">{airport.iataCode}</p>
      <p className="mt-1 text-sm font-medium">{airport.name}</p>
      <div className="mt-2 text-sm tabular-nums text-muted">
        <LocalDateTime utc={utc} zone={airport.timeZone} />
      </div>
    </div>
  );
}

function FlightSchedule({ flight, leg }: { flight: FlightDetails; leg: string }) {
  const statusLabel = { SCHEDULED: 'Scheduled', CANCELLED: 'Cancelled', DEPARTED: 'Departed' };
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{leg}</h2>
          <p className="text-sm text-muted">
            {flight.airline.name} · {flight.flightNumber}
          </p>
        </div>
        <Badge variant={flight.status === 'SCHEDULED' ? 'success' : 'neutral'}>
          {statusLabel[flight.status]}
        </Badge>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 rounded-xl bg-surface-muted p-4 sm:gap-5 sm:p-5">
        <ScheduleStop
          label="Departure"
          airport={flight.departureAirport}
          utc={flight.departureTime}
        />
        <div className="flex flex-col items-center gap-2 pt-6 text-primary">
          <Plane size={20} aria-hidden="true" />
          <span className="flex items-center gap-1 whitespace-nowrap text-xs text-muted">
            <Clock3 size={13} aria-hidden="true" className="hidden sm:block" />
            {formatDuration(Math.round(flight.durationMinutes))}
          </span>
        </div>
        <div className="text-right">
          <ScheduleStop label="Arrival" airport={flight.arrivalAirport} utc={flight.arrivalTime} />
        </div>
      </div>
    </Card>
  );
}

function CabinAllowance({ cabin, leg }: { cabin: DetailsCabin; leg?: string }) {
  return (
    <div className="rounded-lg bg-surface-muted p-3">
      {leg && <p className="mb-1 text-xs font-medium text-muted">{leg}</p>}
      <div className="text-lg font-semibold tabular-nums">
        <Money amount={cabin.price} currency={cabin.currency} />
        <span className="ml-1 text-xs font-normal text-muted">/ seated traveler</span>
      </div>
      <p className="mt-1 text-sm">
        {cabin.availableSeats} {cabin.availableSeats === 1 ? 'seat' : 'seats'} available
      </p>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-muted">
        <BriefcaseBusiness size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>
          {cabin.freeBaggageCount === 0
            ? 'No checked bags included'
            : `${cabin.freeBaggageCount} checked ${cabin.freeBaggageCount === 1 ? 'bag' : 'bags'} included`}
          {cabin.maxBagWeightKg > 0 && ` · up to ${cabin.maxBagWeightKg} kg per bag`}
        </span>
      </p>
    </div>
  );
}

function Policies({ flight }: { flight: FlightDetails }) {
  const { cancellationPolicy, extraBaggagePolicy } = flight;
  return (
    <Card className="space-y-5">
      <section aria-labelledby="cancellation-title">
        <h2 id="cancellation-title" className="text-lg font-semibold">
          Cancellation policy
        </h2>
        {cancellationPolicy.tiers.length > 0 && (
          <ul className="mt-2 divide-y divide-border text-sm">
            {cancellationPolicy.tiers.map((tier) => (
              <li key={tier.minDaysBefore} className="py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span>
                    At least {tier.minDaysBefore} {tier.minDaysBefore === 1 ? 'day' : 'days'} before
                    departure
                  </span>
                  <span className="font-semibold tabular-nums">
                    {tier.refundPercentage}% refund
                  </span>
                </div>
                {tier.description && <p className="mt-1 text-muted">{tier.description}</p>}
              </li>
            ))}
          </ul>
        )}
        {(cancellationPolicy.notes || cancellationPolicy.tiers.length === 0) && (
          <p className="mt-2 whitespace-pre-line text-sm text-muted">
            {cancellationPolicy.notes || 'The airline has not provided cancellation terms.'}
          </p>
        )}
      </section>
      {extraBaggagePolicy && (
        <section className="border-t pt-4" aria-labelledby="extra-baggage-title">
          <h2 id="extra-baggage-title" className="text-lg font-semibold">
            Extra baggage
          </h2>
          <p className="mt-2 text-sm text-muted">
            {extraBaggagePolicy.maxExtraBags === 0 ? (
              'Extra bags are unavailable.'
            ) : (
              <>
                Up to {extraBaggagePolicy.maxExtraBags} extra{' '}
                {extraBaggagePolicy.maxExtraBags === 1 ? 'bag' : 'bags'} per passenger
                {' · '}
                <Money
                  amount={extraBaggagePolicy.extraBagFee}
                  currency={extraBaggagePolicy.currency}
                />{' '}
                per bag
              </>
            )}
          </p>
          {extraBaggagePolicy.notes && (
            <p className="mt-1 whitespace-pre-line text-sm text-muted">
              {extraBaggagePolicy.notes}
            </p>
          )}
        </section>
      )}
    </Card>
  );
}

export function FlightDetailsView({
  flight,
  inbound,
  selection,
  viewer,
  returnIssue,
}: {
  flight: FlightDetails;
  inbound?: FlightDetails;
  selection: DetailsSelection;
  viewer: 'guest' | 'traveler' | 'staff';
  returnIssue?: React.ReactNode;
}) {
  const partyLabel = (
    [
      ['adults', 'adult'],
      ['children', 'child'],
      ['infants', 'infant'],
    ] as const
  )
    .map(([plural, singular]) => {
      const count = Number(selection.party.get(plural));
      return `${count} ${count === 1 ? singular : plural}`;
    })
    .join(' · ');

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <BackToFlights />
      <header className="rounded-2xl bg-petrol bg-linear-to-r from-petrol to-primary px-5 py-7 text-primary-foreground sm:px-8">
        <div className="flex items-center gap-4">
          {flight.airline.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={flight.airline.logoUrl}
              alt={`${flight.airline.name} logo`}
              className="h-14 w-14 shrink-0 rounded-xl bg-white object-contain p-1.5 shadow-sm"
            />
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary-foreground/85">
              {flight.airline.name} · {flight.flightNumber}
            </p>
            <h1 className="mt-1 flex flex-wrap items-center gap-x-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              {flight.departureAirport.iataCode}
              <ArrowRight size={22} aria-label="to" role="img" />
              {flight.arrivalAirport.iataCode}
            </h1>
            <p className="mt-2 text-sm text-primary-foreground/85">
              {selection.roundTrip ? 'Round trip' : 'One way'}
            </p>
          </div>
        </div>
      </header>
      <div className="grid gap-3 lg:grid-cols-2">
        <FlightSchedule
          flight={flight}
          leg={selection.roundTrip ? 'Outbound flight' : 'Flight schedule'}
        />
        {inbound && <FlightSchedule flight={inbound} leg="Return flight" />}
        {!selection.roundTrip && <Policies flight={flight} />}
      </div>
      {returnIssue}
      <section className="space-y-3" aria-labelledby="cabins-title">
        <h2 id="cabins-title" className="text-xl font-semibold">
          Cabins and fares
        </h2>
        {selection.partyError ? (
          <p className="text-sm text-danger">
            {selection.partyError} Return to search to update your travelers.
          </p>
        ) : (
          <p className="text-sm text-muted">{partyLabel}</p>
        )}
        {viewer === 'staff' && (
          <p className="text-sm text-muted">A traveler account is required to book.</p>
        )}
        {flight.cabins.length === 0 ? (
          <Card>No cabins are available for this flight.</Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {flight.cabins.map((cabin) => {
              const returnCabin = inbound?.cabins.find(
                (option) => option.cabinClass === cabin.cabinClass,
              );
              const selected = selection.cabinId
                ? cabin.id === selection.cabinId &&
                  (!selection.returnCabinId || returnCabin?.id === selection.returnCabinId)
                : cabin.cabinClass === selection.cabin;
              const soldOut = cabin.availableSeats === 0 || returnCabin?.availableSeats === 0;
              const fits =
                cabinCanFit(cabin, selection.seatDemand) &&
                (!selection.roundTrip ||
                  (returnCabin && cabinCanFit(returnCabin, selection.seatDemand)));
              const canBook =
                viewer !== 'staff' &&
                !selection.partyError &&
                fits &&
                flight.status === 'SCHEDULED' &&
                (!inbound || inbound.status === 'SCHEDULED');
              const href = canBook
                ? `${ROUTES.flightBook}?${bookingQuery(selection, flight.id, cabin, inbound && returnCabin ? { flightId: inbound.id, cabin: returnCabin } : undefined)}`
                : null;
              return (
                <Card
                  key={cabin.id}
                  className={`flex flex-col gap-3 ${selected ? 'border-primary/50' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">{CABINS[cabin.cabinClass]}</h3>
                    {selected && <Badge variant="primary">Selected in search</Badge>}
                  </div>
                  <CabinAllowance
                    cabin={cabin}
                    leg={selection.roundTrip ? 'Outbound' : undefined}
                  />
                  {returnCabin && <CabinAllowance cabin={returnCabin} leg="Return" />}
                  {soldOut ? (
                    <p className="text-sm font-semibold text-muted">Sold out</p>
                  ) : inbound && !returnCabin ? (
                    <p className="text-sm text-muted">
                      This cabin class is unavailable on the return flight.
                    </p>
                  ) : !selection.partyError && (!selection.roundTrip || inbound) && !fits ? (
                    <p className="text-sm text-muted">Too few seats for your party</p>
                  ) : null}
                  {href && (
                    <Link
                      href={viewer === 'guest' ? loginHref(href) : href}
                      prefetch={false}
                      aria-label={`${viewer === 'guest' ? 'Sign in to select' : 'Select'} ${CABINS[cabin.cabinClass]} cabin`}
                      className="mt-auto inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {viewer === 'guest' ? 'Sign in to select cabin' : 'Select cabin'}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>
      {selection.roundTrip && <Policies flight={flight} />}
    </div>
  );
}
