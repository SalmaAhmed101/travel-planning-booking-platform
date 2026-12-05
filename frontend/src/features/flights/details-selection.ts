import { CABINS, validatePassengerCounts, type SearchParams } from './search-query';
import type { CabinClass, FlightCabin, FlightLeg } from './search-types';

export function isFlightId(value: string) {
  return /^[a-f0-9]{24}$/i.test(value);
}

export function readDetailsSelection(raw: SearchParams) {
  const query = new URLSearchParams();
  for (const key of [
    'adults',
    'children',
    'infants',
    'cabin',
    'cabinId',
    'returnFlightId',
    'returnCabinId',
    'departureDate',
    'returnDate',
  ]) {
    const value = raw[key];
    if (typeof value === 'string' && value) query.set(key, value);
  }

  const party = new URLSearchParams({
    adults: query.get('adults') ?? '1',
    children: query.get('children') ?? '0',
    infants: query.get('infants') ?? '0',
  });
  const partyErrors = validatePassengerCounts(party);
  const invalidParty = ['adults', 'children', 'infants'].some(
    (name) => Array.isArray(raw[name]) || raw[name] === '',
  );
  const partyError = invalidParty
    ? 'Use one valid count for each traveler type.'
    : (partyErrors.adults ?? partyErrors.children ?? partyErrors.infants);
  const cabin = query.get('cabin');
  const returnFlightId = query.get('returnFlightId');

  return {
    query,
    party,
    partyError,
    seatDemand: Number(party.get('adults')) + Number(party.get('children')),
    cabin: cabin && Object.hasOwn(CABINS, cabin) ? (cabin as CabinClass) : null,
    cabinId: query.get('cabinId'),
    returnCabinId: query.get('returnCabinId'),
    roundTrip:
      raw.returnFlightId !== undefined ||
      raw.returnCabinId !== undefined ||
      raw.returnDate !== undefined,
    returnFlightId: returnFlightId && isFlightId(returnFlightId) ? returnFlightId : null,
  };
}

export type DetailsSelection = ReturnType<typeof readDetailsSelection>;

export function isReturnFor(
  outbound: FlightLeg & { airlineId: string },
  inbound: FlightLeg & { airlineId: string },
) {
  return (
    outbound.airlineId === inbound.airlineId &&
    outbound.departureAirport.id === inbound.arrivalAirport.id &&
    outbound.arrivalAirport.id === inbound.departureAirport.id &&
    Date.parse(outbound.arrivalTime) < Date.parse(inbound.departureTime)
  );
}

export function cabinCanFit(cabin: FlightCabin, seatDemand: number) {
  return cabin.availableSeats >= seatDemand;
}

export function bookingQuery(
  selection: DetailsSelection,
  flightId: string,
  cabin: FlightCabin,
  inbound?: { flightId: string; cabin: FlightCabin },
) {
  const query = new URLSearchParams(selection.party);
  query.set('flightId', flightId);
  query.set('cabinId', cabin.id);
  query.set('cabin', cabin.cabinClass);
  if (inbound) {
    query.set('returnFlightId', inbound.flightId);
    query.set('returnCabinId', inbound.cabin.id);
  }
  return query.toString();
}
