/* eslint-disable @typescript-eslint/no-explicit-any */
// Owner: M7 (Req: GEN-01). Helpers for notification items.

export interface AppNotification {
  _id?: string;
  id?: string;
  type?: string;
  title?: string;
  message?: string;
  payload?: Record<string, any> | null;
  isRead?: boolean;
  read?: boolean;
  createdAt?: string;
}

export function notificationId(n: AppNotification): string {
  return String(n._id ?? n.id ?? '');
}

export function isUnread(n: AppNotification): boolean {
  if (typeof n.isRead === 'boolean') return !n.isRead;
  if (typeof n.read === 'boolean') return !n.read;
  return false;
}

function humanize(type?: string): string {
  if (!type) return 'Notification';
  const text = type.replace(/[_-]+/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function notificationTitle(n: AppNotification): string {
  return n.title ?? n.payload?.title ?? humanize(n.type);
}

export function notificationBody(n: AppNotification): string {
  return n.message ?? n.payload?.message ?? '';
}

// Where a click on the notification should go (hand-off table: by type).
export function notificationHref(n: AppNotification): string | null {
  const p: Record<string, any> = n.payload ?? {};
  const type = String(n.type ?? '').toUpperCase();

  if (typeof p.link === 'string' && p.link.startsWith('/')) return p.link;
  if (typeof p.url === 'string' && p.url.startsWith('/')) return p.url;

  if (p.flightBookingId) return `/bookings/flights/${p.flightBookingId}`;
  if (p.hotelBookingId ?? p.reservationId) {
    return `/bookings/hotels/${p.hotelBookingId ?? p.reservationId}`;
  }
  if (p.bookingId) {
    const isHotel =
      type.includes('HOTEL') ||
      type.includes('RESERVATION') ||
      p.bookingType === 'hotel' ||
      p.type === 'hotel';
    return isHotel
      ? `/bookings/hotels/${p.bookingId}`
      : `/bookings/flights/${p.bookingId}`;
  }
  if (p.flightId) return `/moderator/airline/flights/${p.flightId}`;
  if (p.postId) return `/blog/${p.postId}`;
  if (p.hotelId && type.includes('REVIEW')) {
    return `/reviews/hotel/${p.hotelId}`;
  }
  if (p.reportId || type.includes('REPORT')) return '/admin/reports';
  return null;
}