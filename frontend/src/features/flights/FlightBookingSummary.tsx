import { ArrowRight, Plane } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { LocalDateTime } from '@/components/ui/LocalDateTime';
import { Money } from '@/components/ui/Money';
import type { BookingLeg, BookingSummary } from './booking-types';
import { CABINS } from './search-query';
import type { FlightAirport } from './search-types';

function LegSchedule({
  departureAirport,
  arrivalAirport,
  departureTime,
  arrivalTime,
}: {
  departureAirport: FlightAirport;
  arrivalAirport: FlightAirport;
  departureTime: string;
  arrivalTime: string;
}) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
      {(
        [
          ['Departure', departureAirport, departureTime],
          ['Arrival', arrivalAirport, arrivalTime],
        ] as const
      ).map(([label, airport, utc]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="font-medium">{airport.iataCode}</dd>
          <dd className="text-muted">
            <LocalDateTime utc={utc} zone={airport.timeZone} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function BookingTripCard({
  outbound,
  returnLeg,
}: {
  outbound: BookingLeg;
  returnLeg?: BookingLeg;
}) {
  const legs = returnLeg ? [outbound, returnLeg] : [outbound];
  return (
    <Card className="space-y-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <Plane size={17} aria-hidden="true" className="text-primary" /> Your trip
      </h2>
      {legs.map(({ name, flight, cabin }) => (
        <div key={name} className="border-t pt-3">
          <p className="text-sm font-medium">{name === 'outbound' ? 'Outbound' : 'Return'}</p>
          <p className="text-sm text-muted">
            {flight.airline.name} · {flight.flightNumber} · {CABINS[cabin.cabinClass]}
          </p>
          <LegSchedule {...flight} />
        </div>
      ))}
    </Card>
  );
}

export function FlightBookingSummary({ summary }: { summary: BookingSummary }) {
  const { adults, children, infants } = summary.passengerBreakdown;
  const currency = summary.currency;
  const legs = summary.return ? [summary.outbound, summary.return] : [summary.outbound];
  return (
    <section aria-labelledby="booking-summary-title" className="space-y-4">
      <div>
        <h2
          id="booking-summary-title"
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight"
        >
          Review your booking
        </h2>
        <p className="mt-1 text-sm text-muted">
          {adults} {adults === 1 ? 'adult' : 'adults'} · {children}{' '}
          {children === 1 ? 'child' : 'children'} · {infants} {infants === 1 ? 'infant' : 'infants'}{' '}
          ({summary.seatedPassengers} {summary.seatedPassengers === 1 ? 'seat' : 'seats'})
        </p>
      </div>
      {legs.map((leg, index) => (
        <Card className="space-y-3" key={leg.flightId}>
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {index === 0 ? 'Outbound' : 'Return'}
            <span className="inline-flex items-center gap-1.5 text-base text-primary">
              {leg.departureAirport.iataCode} <ArrowRight size={15} aria-label="to" role="img" />{' '}
              {leg.arrivalAirport.iataCode}
            </span>
          </h3>
          <p className="text-sm text-muted">
            {leg.airline.name} · {leg.flightNumber} · {CABINS[leg.cabinClass]}
          </p>
          <LegSchedule {...leg} />
          <dl className="space-y-2 rounded-lg bg-surface-muted p-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt>Fare per adult or child</dt>
              <dd>
                <Money amount={leg.cabinFare} currency={currency} />
              </dd>
            </div>
            {infants > 0 && (
              <div className="flex justify-between gap-4">
                <dt>Fare per infant</dt>
                <dd>
                  <Money amount={leg.infantFare} currency={currency} />
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt>Leg fare for all travelers</dt>
              <dd>
                <Money amount={leg.basePrice} currency={currency} />
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>Extra baggage charges</dt>
              <dd>
                <Money amount={leg.baggageFee} currency={currency} />
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted">
            {leg.freeBaggageCount === 0
              ? 'No checked bags included'
              : `${leg.freeBaggageCount} included checked ${leg.freeBaggageCount === 1 ? 'bag' : 'bags'} · up to ${leg.maxBagWeightKg} kg each`}
          </p>
          {leg.extraBaggage.length > 0 && (
            <ul className="space-y-1 text-sm text-muted" aria-label="Extra baggage by passenger">
              {leg.extraBaggage.map((entry) => (
                <li key={entry.passengerNumber}>
                  Passenger {entry.passengerNumber} ·{' '}
                  {entry.bagWeightsKg.map((weight) => `${weight} kg`).join(', ')}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
      <Card className="space-y-3 border-primary/25">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt>Base fare</dt>
            <dd>
              <Money amount={summary.basePrice} currency={currency} />
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Extra baggage</dt>
            <dd>
              <Money amount={summary.baggageFee} currency={currency} />
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-t pt-3 text-base font-semibold">
            <dt>Total for all travelers</dt>
            <dd>
              <Money amount={summary.totalAmount} currency={currency} />
            </dd>
          </div>
        </dl>
        <p className="text-xs text-muted">
          The fare is locked when the 10-minute seat hold is created.
        </p>
      </Card>
    </section>
  );
}
