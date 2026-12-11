import { cabinCanFit, isFlightId, isReturnFor, readDetailsSelection } from './details-selection';
import type { FlightDetails } from './details-data';
import type { BookingLeg, BookingSelection, PassengerType } from './booking-types';
import type { SearchParams } from './search-query';

export function readBookingSelection(raw: SearchParams) {
  const selected = readDetailsSelection(raw);
  const flightId = raw.flightId;
  const cabinId = selected.cabinId;
  const outboundValid =
    typeof flightId === 'string' &&
    isFlightId(flightId) &&
    cabinId &&
    isFlightId(cabinId) &&
    (raw.cabin === undefined || selected.cabin);
  const returnValid =
    !selected.roundTrip ||
    (selected.returnFlightId &&
      selected.returnCabinId &&
      isFlightId(selected.returnCabinId) &&
      typeof flightId === 'string' &&
      selected.returnFlightId.toLowerCase() !== flightId.toLowerCase());
  if (!outboundValid || !returnValid || selected.partyError) return null;

  selected.query.set('flightId', flightId);
  return {
    ...selected,
    flightId: flightId.toLowerCase(),
    cabinId: cabinId.toLowerCase(),
    returnFlightId: selected.returnFlightId?.toLowerCase(),
    returnCabinId: selected.returnCabinId?.toLowerCase(),
  };
}

export function prepareBookingSelection(
  selected: NonNullable<ReturnType<typeof readBookingSelection>>,
  flight: FlightDetails,
  inbound?: FlightDetails,
) {
  const cabin = flight.cabins.find((option) => option.id === selected.cabinId);
  const returnCabin = inbound?.cabins.find((option) => option.id === selected.returnCabinId);
  if (!cabin || (selected.cabin && selected.cabin !== cabin.cabinClass)) return null;
  if (!cabinCanFit(cabin, selected.seatDemand)) return null;
  let returnLeg: BookingLeg | undefined;
  if (selected.returnFlightId) {
    if (!inbound || !returnCabin || !isReturnFor(flight, inbound)) return null;
    if (cabin.cabinClass !== returnCabin.cabinClass || cabin.currency !== returnCabin.currency)
      return null;
    if (!cabinCanFit(returnCabin, selected.seatDemand)) return null;
    returnLeg = { name: 'return', flight: inbound, cabin: returnCabin };
  }

  const countFields: [string, PassengerType][] = [
    ['adults', 'ADULT'],
    ['children', 'CHILD'],
    ['infants', 'INFANT'],
  ];
  const passengerTypes = countFields.flatMap(([field, type]) =>
    Array.from({ length: Number(selected.party.get(field)) }, () => type),
  );
  return {
    outbound: { name: 'outbound', flight, cabin },
    returnLeg,
    passengerTypes,
  } satisfies Omit<BookingSelection, 'loginTarget'>;
}
