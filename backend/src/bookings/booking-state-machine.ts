import { ConflictException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { BookingStatus } from '../common/enums';

// GEN-11: Strict allowed booking lifecycle transitions
export const ALLOWED_BOOKING_TRANSITIONS: Record<
  BookingStatus,
  BookingStatus[]
> = {
  [BookingStatus.PENDING_PAYMENT]: [
    BookingStatus.CONFIRMED,
    BookingStatus.EXPIRED,
  ],
  [BookingStatus.CONFIRMED]: [BookingStatus.COMPLETED, BookingStatus.CANCELLED],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.EXPIRED]: [],
  [BookingStatus.CANCELLED]: [],
};

export function assertValidBookingTransition(
  from: BookingStatus,
  to: BookingStatus,
): void {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new ConflictException(
      `Invalid booking state transition from ${from} to ${to}`,
    );
  }
}

export function generateBookingReference(prefix: 'FLT' | 'HTL'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${code}`;
}
