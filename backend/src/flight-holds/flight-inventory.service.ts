import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import type { ClientSession } from 'mongoose';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import { BookingStatus } from '../common/enums';
import { upcomingScheduledFlight } from '../flights/flight-read.util';
import { Flight } from '../flights/schemas/flight.schema';
import { FlightHold, FlightHoldStatus } from './flight-hold.schema';

interface CommitFlightHold {
  holdId: string;
  bookingId: string;
  flightId?: string;
}

@Injectable()
export class FlightInventoryService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(FlightHold.name) private readonly holds: Model<FlightHold>,
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
  ) {}

  // Call before the booking status transition when sharing the caller's transaction.
  async commitHold(
    data: CommitFlightHold,
    session?: ClientSession,
  ): Promise<void> {
    const { holdId, bookingId, flightId } = data;
    if (
      !Types.ObjectId.isValid(holdId) ||
      holdId.toLowerCase() !== bookingId.toLowerCase()
    ) {
      throw new BadRequestException('Invalid hold or booking ID');
    }

    await this.inTransaction(session, async (transaction) => {
      const hold = await this.holds
        .findById(holdId)
        .session(transaction)
        .lean()
        .exec();
      if (!hold || (flightId && !hold.legs[0].flightId.equals(flightId))) {
        throw new ConflictException('Flight hold not found');
      }
      const status = await this.bookingStatus(hold, transaction);
      const now = new Date(Date.now());
      if (
        hold.status === FlightHoldStatus.BOOKED &&
        (status === BookingStatus.CONFIRMED ||
          status === BookingStatus.COMPLETED)
      )
        return;
      if (
        status !== BookingStatus.PENDING_PAYMENT ||
        hold.status === FlightHoldStatus.RELEASED ||
        hold.expiresAt <= now
      ) {
        throw new ConflictException(
          'Flight hold has expired or is no longer active',
        );
      }
      if (hold.status === FlightHoldStatus.BOOKED) return;

      await this.changeCabins(hold, 'heldSeats', transaction, true);
      if (hold.expiresAt.getTime() <= Date.now()) {
        throw new ConflictException('Flight hold expired during confirmation');
      }
      await this.setStatus(hold, FlightHoldStatus.BOOKED, transaction);
    });
  }

  async releaseHold(holdId: string, session?: ClientSession): Promise<void> {
    await this.release(holdId, false, session);
  }

  async releaseBooked(
    bookingId: string,
    session?: ClientSession,
  ): Promise<void> {
    await this.release(bookingId, true, session);
  }

  private async release(
    id: string,
    bookedOnly: boolean,
    session?: ClientSession,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(id)) return;
    await this.inTransaction(session, async (transaction) => {
      const hold = await this.holds
        .findById(id)
        .session(transaction)
        .lean()
        .exec();
      if (!hold || hold.status === FlightHoldStatus.RELEASED) return;

      const status = await this.bookingStatus(hold, transaction);
      const isClosed =
        status === BookingStatus.CANCELLED || status === BookingStatus.EXPIRED;
      if (bookedOnly && status !== BookingStatus.CANCELLED) return;
      if (hold.status === FlightHoldStatus.BOOKED && !isClosed) return;
      if (
        hold.status === FlightHoldStatus.HELD &&
        !isClosed &&
        status !== BookingStatus.PENDING_PAYMENT
      )
        return;

      // A separate legacy status update can close a booking after its seats
      // were moved to booked. Release the bucket recorded by the hold.
      const counter =
        hold.status === FlightHoldStatus.BOOKED ? 'bookedSeats' : 'heldSeats';
      await this.changeCabins(hold, counter, transaction);
      await this.setStatus(hold, FlightHoldStatus.RELEASED, transaction);
    });
  }

  private async bookingStatus(hold: FlightHold, session: ClientSession) {
    const booking = await this.bookings
      .findOne({
        _id: hold._id,
        userId: hold.userId,
      })
      .select('status')
      .session(session)
      .lean()
      .exec();
    return booking?.status;
  }

  private async changeCabins(
    hold: FlightHold,
    counter: 'heldSeats' | 'bookedSeats',
    session: ClientSession,
    confirm = false,
  ): Promise<void> {
    for (const leg of hold.legs) {
      const result = await this.flights
        .updateOne(
          {
            _id: leg.flightId,
            ...(confirm && upcomingScheduledFlight(new Date(Date.now()))),
            cabins: {
              $elemMatch: { _id: leg.cabinId, [counter]: { $gte: hold.seats } },
            },
          },
          {
            $inc: {
              ['cabins.$.' + counter]: -hold.seats,
              ...(confirm && { 'cabins.$.bookedSeats': hold.seats }),
            },
            ...(!confirm && {
              $pull: { seatAssignments: { holdId: hold._id } },
            }),
          },
          { session },
        )
        .exec();
      if (!result.matchedCount) {
        throw new ConflictException('Flight inventory could not be updated');
      }
    }
  }

  private async setStatus(
    hold: FlightHold,
    status: FlightHoldStatus,
    session: ClientSession,
  ) {
    const result = await this.holds
      .updateOne(
        { _id: hold._id, status: hold.status },
        { $set: { status } },
        { session },
      )
      .exec();
    if (!result.matchedCount)
      throw new ConflictException('Flight hold changed');
  }

  private async inTransaction(
    session: ClientSession | undefined,
    operation: (transaction: ClientSession) => Promise<void>,
  ): Promise<void> {
    if (session) {
      await operation(session);
      return;
    }
    await this.connection.transaction(operation);
  }
}
