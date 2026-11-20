import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { stringify } from 'csv-stringify';
import { Model, Types } from 'mongoose';
import { Readable } from 'node:stream';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import type { BookingPassenger } from '../bookings/schemas/flight-booking.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { PassengerType } from '../common/enums';
import { paginate } from '../common/utils/paginate.util';
import { FLIGHT_BOOKING_STATUSES } from './dto/flight-bookings.dto';
import type { FlightBookingsResponseDto } from './dto/flight-bookings.dto';
import { FlightsService } from './flights.service';

type BookingItem = FlightBookingsResponseDto['items'][number];
type PassengerRow = Pick<
  BookingPassenger,
  'firstName' | 'lastName' | 'seatNumber' | 'type'
>;
type BookingRow = Pick<
  FlightBooking,
  'bookingReference' | 'cabinClass' | 'flightId'
> & {
  status: BookingItem['status'];
  passengers?: PassengerRow[];
};

const bookingFields = [
  'bookingReference',
  'status',
  'cabinClass',
  'flightId',
  'passengers.firstName',
  'passengers.lastName',
  'passengers.seatNumber',
  'passengers.type',
].join(' ');
const bookingOrder = { createdAt: -1, _id: -1 } as const;

export const PASSENGER_CSV_COLUMNS = [
  'bookingReference',
  'status',
  'cabinClass',
  'firstName',
  'lastName',
  'seatNumber',
];

function spreadsheetText(value: string | null): string {
  if (!value) return '';
  // Spreadsheets can interpret a formula even after leading whitespace.
  return /^[\t\r\n]|^[\s\u200B]*[=+\-@＝＋－＠]/u.test(value)
    ? "'" + value
    : value;
}

@Injectable()
export class FlightBookingListService {
  constructor(
    private readonly flights: FlightsService,
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
  ) {}

  async list(
    id: Types.ObjectId,
    user: AuthUser,
    page: number,
  ): Promise<FlightBookingsResponseDto> {
    const flight = await this.flights.findAssignedFlight(id, user);
    const filter = this.bookingFilter(id, flight.airlineId);
    const pageSize = APP_CONSTANTS.PAGE_SIZE;
    const [rows, total] = await Promise.all([
      this.bookings
        .find(filter, bookingFields)
        .sort(bookingOrder)
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean<BookingRow[]>()
        .exec(),
      this.bookings.countDocuments(filter).exec(),
    ]);
    return {
      ...paginate(
        rows.map((row) => this.toItem(id, row)),
        total,
        page,
        pageSize,
      ),
      cabins: (flight.cabins ?? []).map((cabin) => ({
        cabinClass: cabin.cabinClass,
        availableSeats: Math.max(
          0,
          cabin.seatCount - (cabin.bookedSeats ?? 0) - (cabin.heldSeats ?? 0),
        ),
      })),
    };
  }

  async exportPassengers(
    id: Types.ObjectId,
    user: AuthUser,
  ): Promise<Readable> {
    const flight = await this.flights.findAssignedFlight(id, user);
    const cursor = this.bookings
      .find(this.bookingFilter(id, flight.airlineId), bookingFields)
      .sort(bookingOrder)
      .lean<BookingRow[]>()
      .cursor();

    const toItem = (row: BookingRow) => this.toItem(id, row);
    async function* rows() {
      try {
        for await (const booking of cursor) {
          const { bookingReference, status, cabinClass, passengers } =
            toItem(booking);
          for (const { firstName, lastName, seatNumber } of passengers) {
            yield [
              bookingReference,
              status,
              cabinClass,
              firstName,
              lastName,
              seatNumber,
            ].map(spreadsheetText);
          }
        }
      } finally {
        await cursor.close();
      }
    }
    return Readable.from(rows()).compose(
      stringify({
        header: true,
        columns: PASSENGER_CSV_COLUMNS,
        bom: true,
        record_delimiter: 'windows',
        quote_record_delimiter: true,
      }),
    );
  }

  private bookingFilter(flightId: Types.ObjectId, airlineId: Types.ObjectId) {
    return {
      airlineId,
      status: { $in: FLIGHT_BOOKING_STATUSES },
      $or: [{ flightId }, { returnFlightId: flightId }],
    };
  }

  private toItem(id: Types.ObjectId, booking: BookingRow): BookingItem {
    const passengers = booking.passengers ?? [];
    const isOutbound = id.equals(booking.flightId);
    return {
      bookingReference: booking.bookingReference || null,
      status: booking.status,
      cabinClass: booking.cabinClass,
      seats: passengers.filter(({ type }) => type !== PassengerType.INFANT)
        .length,
      passengers: passengers.map(({ firstName, lastName, seatNumber }) => ({
        firstName,
        lastName,
        seatNumber: isOutbound ? (seatNumber ?? null) : null,
      })),
    };
  }
}
