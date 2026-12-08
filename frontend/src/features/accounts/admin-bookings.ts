// Owner: M2 (Req: ACC-17)
// Helpers for /admin/bookings (no React here, so it is unit-tested).

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type AdminBookingStatus = (typeof BOOKING_STATUSES)[number];

/** One row of GET /api/admin/bookings (read-only summary). */
export interface AdminBooking extends Record<string, unknown> {
  id: string;
  bookingType: 'FLIGHT' | 'HOTEL';
  reference: string | null;
  status: AdminBookingStatus;
  totalAmount: number;
  currency: string | null;
  createdAt: string | null;
  user: { id: string; fullName: string; email: string } | null;
  provider: string | null;
  flight: {
    flightNumber: string | null;
    from: string | null;
    to: string | null;
    departureTime: string | null;
    departureTimeZone: string | null;
    tripType: string | null;
    cabinClass: string | null;
    passengers: number;
  } | null;
  hotel: {
    checkIn: string | null;
    checkOut: string | null;
    nights: number | null;
    rooms: number;
  } | null;
}

export interface AdminBookingsPage {
  items: AdminBooking[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface BookingFilters {
  type: 'FLIGHT' | 'HOTEL' | '';
  status: AdminBookingStatus | '';
  from: string;
  to: string;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/** A real calendar date in YYYY-MM-DD form, else ''. */
export function isoDateOrEmpty(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
    ? value
    : '';
}

export function parseBookingFilters(params: RawParams): BookingFilters {
  const type = first(params.type).toUpperCase();
  const status = first(params.status).toUpperCase();
  const page = Number.parseInt(first(params.page), 10);
  return {
    type: type === 'FLIGHT' || type === 'HOTEL' ? type : '',
    status: (BOOKING_STATUSES as readonly string[]).includes(status)
      ? (status as AdminBookingStatus)
      : '',
    from: isoDateOrEmpty(first(params.from)),
    to: isoDateOrEmpty(first(params.to)),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function bookingsQuery(
  filters: BookingFilters,
  overrides: Partial<BookingFilters> = {},
): string {
  const f = { ...filters, ...overrides };
  const q = new URLSearchParams();
  if (f.type) q.set('type', f.type);
  if (f.status) q.set('status', f.status);
  if (f.from) q.set('from', f.from);
  if (f.to) q.set('to', f.to);
  if (f.page > 1) q.set('page', String(f.page));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Checked before calling the backend, which also rejects it. */
export function dateRangeError(f: Pick<BookingFilters, 'from' | 'to'>): string | null {
  return f.from && f.to && f.from > f.to
    ? 'The "from" date must not be after the "to" date.'
    : null;
}

export function statusLabel(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** "CAI → LHR · MS900 · 2 passengers" or "3 nights · 1 room". */
export function bookingSummary(b: Pick<AdminBooking, 'flight' | 'hotel'>): string {
  if (b.flight) {
    const route = b.flight.from && b.flight.to ? `${b.flight.from} → ${b.flight.to}` : '';
    const people = `${b.flight.passengers} passenger${b.flight.passengers === 1 ? '' : 's'}`;
    return [route, b.flight.flightNumber, people].filter(Boolean).join(' · ');
  }
  if (b.hotel) {
    const nights = b.hotel.nights ? `${b.hotel.nights} night${b.hotel.nights === 1 ? '' : 's'}` : '';
    const rooms = `${b.hotel.rooms} room${b.hotel.rooms === 1 ? '' : 's'}`;
    return [nights, rooms].filter(Boolean).join(' · ');
  }
  return '';
}
