import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';
import { CABINS } from './search-query';
import type { CabinClass, ReferenceAirport } from './search-types';

const localDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;
const dayMs = 24 * 60 * 60 * 1000;

const withSeconds = (value: string) => (value.length === 16 ? value + ':00' : value);

function localDateTime(value: string) {
  if (!localDateTimePattern.test(value)) return undefined;
  const local = withSeconds(value);
  const calendarCheck = new Date(local + 'Z');
  return Number.isFinite(calendarCheck.getTime()) &&
    calendarCheck.toISOString().slice(0, 19) === local
    ? local
    : undefined;
}

function comparableInstant(local: string, zone: string) {
  if (!zone) return undefined;
  const instant = fromZonedTime(local, zone).getTime();
  if (!Number.isFinite(instant)) return undefined;
  // Let the API resolve wall times around an offset transition.
  if (
    formatInTimeZone(instant - dayMs, zone, 'xxx') !==
    formatInTimeZone(instant + dayMs, zone, 'xxx')
  ) {
    return undefined;
  }
  return instant;
}

export function flightSetupSchema(airports: readonly ReferenceAirport[], now = Date.now) {
  const zones = new Map(airports.map((airport) => [airport._id, airport.time_zone]));
  return z
    .object({
      flightNumber: z
        .string()
        .trim()
        .min(1, 'Enter the flight number.')
        .transform((value) => value.toUpperCase()),
      departureAirportId: z.string().refine((id) => zones.has(id), 'Choose a departure airport.'),
      arrivalAirportId: z.string().refine((id) => zones.has(id), 'Choose an arrival airport.'),
      departureDateTime: z.string(),
      arrivalDateTime: z.string(),
    })
    .superRefine((fields, ctx) => {
      if (fields.departureAirportId && fields.departureAirportId === fields.arrivalAirportId) {
        ctx.addIssue({
          code: 'custom',
          path: ['arrivalAirportId'],
          message: 'Choose a different arrival airport.',
        });
      }
      const departureLocal = localDateTime(fields.departureDateTime);
      const arrivalLocal = localDateTime(fields.arrivalDateTime);
      if (!departureLocal)
        ctx.addIssue({
          code: 'custom',
          path: ['departureDateTime'],
          message: 'Enter a valid departure date and time.',
        });
      if (!arrivalLocal)
        ctx.addIssue({
          code: 'custom',
          path: ['arrivalDateTime'],
          message: 'Enter a valid arrival date and time.',
        });
      const departure = departureLocal
        ? comparableInstant(departureLocal, zones.get(fields.departureAirportId) ?? '')
        : undefined;
      const arrival = arrivalLocal
        ? comparableInstant(arrivalLocal, zones.get(fields.arrivalAirportId) ?? '')
        : undefined;
      if (departure !== undefined && departure <= now()) {
        ctx.addIssue({
          code: 'custom',
          path: ['departureDateTime'],
          message: 'Departure time must be in the future.',
        });
      }
      if (departure !== undefined && arrival !== undefined && arrival <= departure) {
        ctx.addIssue({
          code: 'custom',
          path: ['arrivalDateTime'],
          message: 'Arrival must be after departure.',
        });
      }
    })
    .transform((fields) => ({
      ...fields,
      departureDateTime: withSeconds(fields.departureDateTime),
      arrivalDateTime: withSeconds(fields.arrivalDateTime),
    }));
}

export type FlightSetupFields = z.input<ReturnType<typeof flightSetupSchema>>;

export interface CreatedFlight {
  id: string;
  flightNumber: string;
  departureAirportId: string;
  arrivalAirportId: string;
  departureTime: string;
  arrivalTime: string;
}

export const cabinClasses = Object.keys(CABINS) as CabinClass[];

const numberField = (valid: (value: number) => boolean, message: string) =>
  z.string().refine((value) => value.trim().length > 0 && valid(Number(value)), message);
const wholeNumber = (value: number) => Number.isSafeInteger(value);

export function cabinSetupSchema(used: readonly CabinClass[] = [], capacityOptional = false) {
  return z.object({
    cabinClass: z
      .string()
      .refine((value) => Object.hasOwn(CABINS, value), 'Choose a cabin class.')
      .refine(
        (value) => !used.some((cabin) => cabin === value),
        'This cabin class is already configured.',
      ),
    seatCount: z
      .string()
      .refine(
        (value) =>
          (capacityOptional && value === '') || (wholeNumber(Number(value)) && Number(value) > 0),
        'Enter a positive whole number of seats.',
      ),
    price: numberField(
      (value) => Number.isFinite(value) && value >= 0.01 && value === Number(value.toFixed(2)),
      'Enter a positive fare with up to two decimal places.',
    ),
    freeBaggageCount: numberField(
      (value) => wholeNumber(value) && value >= 0,
      'Enter zero or a whole number of bags.',
    ),
    maxBagWeightKg: numberField(
      (value) => Number.isFinite(value) && value >= 0,
      'Enter a weight of zero or more.',
    ),
  });
}

export type CabinSetupFields = z.input<ReturnType<typeof cabinSetupSchema>>;
const cabinNumberFields = ['seatCount', 'price', 'freeBaggageCount', 'maxBagWeightKg'] as const;
type CabinNumbers = Record<(typeof cabinNumberFields)[number], number>;

export interface SavedCabin extends CabinNumbers {
  id: string;
  cabinClass: CabinClass;
  currency: string;
}

export type EditableCabin = Omit<SavedCabin, 'seatCount'> & { seatCount?: number };

export function cabinSetupValues(verified: CabinSetupFields): CabinNumbers {
  return {
    seatCount: Number(verified.seatCount),
    price: Number(verified.price),
    freeBaggageCount: Number(verified.freeBaggageCount),
    maxBagWeightKg: Number(verified.maxBagWeightKg),
  };
}

export function cabinSetupPatch(saved: Partial<CabinNumbers>, verified: Partial<CabinNumbers>) {
  const changes: Partial<CabinNumbers> = {};
  for (const field of cabinNumberFields) {
    if (verified[field] !== undefined && saved[field] !== verified[field])
      changes[field] = verified[field];
  }
  return changes;
}
