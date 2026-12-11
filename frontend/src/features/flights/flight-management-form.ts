import type { FlightDetails } from './details-data';
import type { CreatedFlight, FlightSetupFields } from './flight-setup-form';

export type ManagedFlight = Omit<FlightDetails, 'durationMinutes'> & {
  durationMinutes?: number;
};

export type FlightWrite = CreatedFlight &
  Pick<FlightDetails, 'airlineId' | 'status' | 'departureLocalDate'>;

export function schedulePatch(initial: FlightSetupFields, values: FlightSetupFields) {
  const patch: Partial<Omit<FlightSetupFields, 'flightNumber'>> = {};
  for (const leg of ['departure', 'arrival'] as const) {
    const airport = `${leg}AirportId` as const;
    const time = `${leg}DateTime` as const;
    const withSeconds = (value: string) => (value.length === 16 ? `${value}:00` : value);
    const changedAirport = values[airport] !== initial[airport];
    if (changedAirport) patch[airport] = values[airport];
    if (changedAirport || withSeconds(values[time]) !== withSeconds(initial[time])) {
      patch[time] = withSeconds(values[time]);
    }
  }
  return patch;
}

export const flightStatusLabel = {
  SCHEDULED: 'Scheduled',
  CANCELLED: 'Cancelled',
  DEPARTED: 'Departed',
} as const;

export function canManageFlight(status: ManagedFlight['status'], readUnavailable = false) {
  return status === 'SCHEDULED' && !readUnavailable;
}

export function cancelFlightBody(reason: string) {
  const trimmed = reason.trim();
  return { confirm: true as const, ...(trimmed && { reason: trimmed }) };
}
