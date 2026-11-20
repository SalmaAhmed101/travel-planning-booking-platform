import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import { BookingStatus, PassengerType } from '../common/enums';
import { upcomingScheduledFlight } from '../flights/flight-read.util';
import { Flight } from '../flights/schemas/flight.schema';
import { FlightHold, FlightHoldStatus } from './flight-hold.schema';
import { FlightSeatLeg } from './flight-seat-selection.dto';
import type {
  FlightSeatSelectionDto,
  SelectFlightSeatDto,
} from './flight-seat-selection.dto';

@Injectable()
export class FlightSeatSelectionService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
    @InjectModel(FlightHold.name) private readonly holds: Model<FlightHold>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
  ) {}

  async select(
    id: Types.ObjectId,
    userId: string,
    dto: SelectFlightSeatDto,
  ): Promise<FlightSeatSelectionDto> {
    const ownership = { _id: id, userId: new Types.ObjectId(userId) };
    return this.connection.transaction(async (session) => {
      const booking = await this.bookings
        .findOne(ownership)
        .select(
          'status holdExpiresAt flightId returnFlightId airlineId cabinClass passengers.type',
        )
        .session(session)
        .lean()
        .exec();
      if (!booking) throw new NotFoundException('Flight booking not found');

      const pending = booking.status === BookingStatus.PENDING_PAYMENT;
      if (!pending && booking.status !== BookingStatus.CONFIRMED) {
        throw new ConflictException(
          'This booking is not eligible for seat selection',
        );
      }
      const passengerIndex = dto.passengerNumber - 1;
      const passenger = booking.passengers?.[passengerIndex];
      if (!passenger)
        throw new BadRequestException('Passenger is not part of this booking');
      if (passenger.type === PassengerType.INFANT) {
        throw new BadRequestException('Infants do not occupy a seat');
      }
      const outbound = dto.leg === FlightSeatLeg.OUTBOUND;
      const flightId = outbound ? booking.flightId : booking.returnFlightId;
      if (!flightId)
        throw new BadRequestException('This booking has no return leg');

      const hold = await this.holds
        .findOne(ownership)
        .session(session)
        .lean()
        .exec();
      const inventoryLeg = hold?.legs.find((leg) =>
        leg.flightId.equals(flightId),
      );
      if (
        !hold ||
        !inventoryLeg ||
        hold.status !==
          (pending ? FlightHoldStatus.HELD : FlightHoldStatus.BOOKED)
      ) {
        throw new ConflictException(
          'The booking has no active inventory for this leg',
        );
      }
      const checkedAt = new Date(Date.now());
      if (
        pending &&
        (!booking.holdExpiresAt ||
          booking.holdExpiresAt <= checkedAt ||
          hold.expiresAt <= checkedAt)
      ) {
        throw new ConflictException('This flight hold has expired');
      }
      const { cabinId } = inventoryLeg;
      const [cabinClass, seatNumber] = dto.seatNumber.split('-');
      const slot = Number(seatNumber);
      if (
        cabinClass !== booking.cabinClass ||
        !Number.isSafeInteger(slot) ||
        slot < 1
      ) {
        throw new BadRequestException(
          'Seat number must belong to the booked cabin',
        );
      }

      const flightFilter = { _id: flightId, airlineId: booking.airlineId };
      const flight = await this.flights
        .findOne({
          ...flightFilter,
          ...upcomingScheduledFlight(new Date(Date.now())),
        })
        .select('cabins')
        .session(session)
        .lean()
        .exec();
      const cabin = flight?.cabins.find(
        (cabin) =>
          cabin._id.equals(cabinId) && cabin.cabinClass === booking.cabinClass,
      );
      if (!cabin)
        throw new ConflictException(
          'This flight or cabin is no longer available',
        );
      if (slot > cabin.seatCount)
        throw new BadRequestException(
          'Seat number exceeds the booked cabin’s capacity',
        );

      const assignment = {
        holdId: hold._id,
        passengerNumber: dto.passengerNumber,
        cabinId,
        slot,
      };
      // A single flight update both acquires the new slot and replaces this
      // passenger’s previous seat. A conflicting slot leaves the old seat intact.
      const result = await this.flights
        .updateOne(
          {
            ...flightFilter,
            ...upcomingScheduledFlight(new Date(Date.now())),
            cabins: {
              $elemMatch: {
                _id: cabinId,
                cabinClass: booking.cabinClass,
                seatCount: { $gte: slot },
              },
            },
            $nor: [
              {
                seatAssignments: {
                  $elemMatch: {
                    cabinId,
                    slot,
                    $or: [
                      { holdId: { $ne: hold._id } },
                      { passengerNumber: { $ne: dto.passengerNumber } },
                    ],
                  },
                },
              },
            ],
          },
          [
            {
              $set: {
                seatAssignments: {
                  $concatArrays: [
                    {
                      $filter: {
                        input: { $ifNull: ['$seatAssignments', []] },
                        as: 'seat',
                        cond: {
                          $or: [
                            { $ne: ['$$seat.holdId', hold._id] },
                            {
                              $ne: [
                                '$$seat.passengerNumber',
                                dto.passengerNumber,
                              ],
                            },
                          ],
                        },
                      },
                    },
                    [assignment],
                  ],
                },
              },
            },
          ],
          { session, updatePipeline: true },
        )
        .exec();
      if (!result.matchedCount)
        throw new ConflictException(
          'The chosen seat or flight is no longer available',
        );

      const now = new Date(Date.now());
      if (pending && hold.expiresAt <= now) {
        throw new ConflictException('This flight hold has expired');
      }
      // Lock the booking against a concurrent status change and preserve the
      // outbound seat snapshot consumed by the existing e-ticket.
      const saved = await this.bookings
        .updateOne(
          {
            ...ownership,
            status: booking.status,
            ...(pending && { holdExpiresAt: { $gt: now } }),
          },
          {
            $currentDate: { updatedAt: true },
            ...(outbound && {
              $set: {
                [`passengers.${passengerIndex}.seatNumber`]: dto.seatNumber,
              },
            }),
          },
          { session, timestamps: false },
        )
        .exec();
      if (!saved.matchedCount)
        throw new ConflictException(
          'This booking is no longer eligible for seat selection',
        );

      return {
        bookingId: id.toHexString(),
        flightId: flightId.toHexString(),
        cabinId: cabinId.toHexString(),
        passengerNumber: dto.passengerNumber,
        leg: dto.leg,
        seatNumber: dto.seatNumber,
      };
    });
  }
}
