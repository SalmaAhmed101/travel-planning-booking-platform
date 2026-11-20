import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { BookingType } from '../common/enums';

export interface BookingInfo {
  status?: string;
  reference?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// THE ONLY FILE THAT KNOWS MEMBER 5's BOOKING DATA.
// The team contract names two shared schemas: FlightBooking and HotelBooking.
// If their field names differ, change these lists. Nothing else needs to change.
// ─────────────────────────────────────────────────────────────────────────────
const OWNER_FIELDS = ['userId', 'user', 'user_id', 'ownerId'];
const REFERENCE_FIELDS = [
  'bookingReference',
  'reference',
  'confirmationCode',
  'referenceCode',
  'code',
];

@Injectable()
export class BookingLookupService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  // Returns the booking's status + reference if the booking exists AND belongs to userId.
  // Missing booking and someone else's booking give the SAME 404 (no probing).
  async findOwnedBooking(
    type: BookingType,
    bookingId: Types.ObjectId,
    userId: string,
  ): Promise<BookingInfo> {
    const model = this.modelFor(type);

    const booking = (await model.findById(bookingId).lean()) as Record<
      string,
      any
    > | null;
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    // Fail closed: if we cannot tell who owns it, we must not allow it
    const ownerField = OWNER_FIELDS.find(
      (f) => booking[f] !== undefined && booking[f] !== null,
    );
    if (!ownerField) {
      throw new InternalServerErrorException(
        'Cannot determine the owner of this booking. The booking lookup adapter needs updating.',
      );
    }
    if (String(booking[ownerField]) !== userId) {
      throw new NotFoundException('Booking not found');
    }

    const referenceField = REFERENCE_FIELDS.find(
      (f) => typeof booking[f] === 'string' && booking[f],
    );

    return {
      status: booking.status !== undefined ? String(booking.status) : undefined,
      reference: referenceField ? String(booking[referenceField]) : undefined,
    };
  }

  // Finds the registered model by name, e.g. "FlightBooking" / "HotelBooking"
  private modelFor(type: BookingType) {
    const word = type === BookingType.FLIGHT ? 'flight' : 'hotel';
    const names = this.connection.modelNames();

    const name =
      names.find((n) => n.toLowerCase() === `${word}booking`) ??
      names.find(
        (n) =>
          n.toLowerCase().includes(word) && n.toLowerCase().includes('booking'),
      );

    if (!name) {
      throw new ServiceUnavailableException(
        `Booking lookup is unavailable: no ${word} booking model is registered.`,
      );
    }
    return this.connection.model(name);
  }
}
