import type { BookingStatus, Paginated } from '@/lib/types';
import type { CabinClass } from './search-types';

type ListedPassenger = {
  firstName: string;
  lastName: string;
  seatNumber: string | null;
};

export type FlightBookingRow = {
  bookingReference: string | null;
  status: Extract<BookingStatus, 'CONFIRMED' | 'CANCELLED'>;
  cabinClass: CabinClass;
  seats: number;
  passengers: ListedPassenger[];
};

export type FlightBookingList = Paginated<FlightBookingRow> & {
  cabins: { cabinClass: CabinClass; availableSeats: number }[];
};

// FLT-29 limits pages so the 10-booking database offset stays a safe integer.
const lastSafePage = Math.floor(Number.MAX_SAFE_INTEGER / 10);

export function readFlightBookingsPage(value: string | string[] | undefined) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return 1;
  const page = Number(value);
  return page <= lastSafePage ? page : 1;
}

export function flightBookingsPageHref(path: string, page: number) {
  return page === 1 ? path : `${path}?page=${page}`;
}
