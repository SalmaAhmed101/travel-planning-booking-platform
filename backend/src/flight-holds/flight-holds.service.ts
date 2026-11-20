import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { isUUID } from 'class-validator';
import { Connection, Model, mongo, Types } from 'mongoose';
import type { ClientSession } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import { BookingStatus } from '../common/enums';
import type { SubmitFlightPassengerDetailsDto } from '../flights/dto/flight-passenger-details.dto';
import { upcomingScheduledFlight } from '../flights/flight-read.util';
import { FlightPassengerDetailsService } from '../flights/flight-passenger-details.service';
import type { PreparedFlightPassengerDetails } from '../flights/flight-passenger-details.service';
import { Flight } from '../flights/schemas/flight.schema';
import type { FlightHoldResponseDto } from './flight-hold.dto';
import { FlightHold, FlightHoldStatus } from './flight-hold.schema';

const HOLD_DURATION_MS = 10 * 60 * 1000;
type SelectedLeg = PreparedFlightPassengerDetails['outbound'];

@Injectable()
export class FlightHoldsService implements OnModuleInit {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(FlightHold.name) private readonly holds: Model<FlightHold>,
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    private readonly passengerDetails: FlightPassengerDetailsService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.holds.createIndexes();
  }

  async reserve(
    userId: string,
    key: string | undefined,
    dto: SubmitFlightPassengerDetailsDto,
  ): Promise<FlightHoldResponseDto> {
    if (!key || !isUUID(key, '4')) {
      throw new BadRequestException('Idempotency-Key must be a UUID v4');
    }
    const owner = new Types.ObjectId(userId);
    const scope = { userId: owner, idempotencyKey: key.toLowerCase() };
    const requestDigest = this.digest(dto);

    try {
      return await this.connection.transaction(async (session) => {
        const existing = await this.holds
          .findOne(scope)
          .session(session)
          .lean()
          .exec();
        if (existing) return this.replay(existing, requestDigest, session);

        const prepared = await this.passengerDetails.prepare(dto, session);
        const { outbound, summary, seatedPassengers } = prepared;
        const now = new Date(Date.now());
        const holdExpiresAt = new Date(now.getTime() + HOLD_DURATION_MS);
        const bookingId = new Types.ObjectId();

        // Writing the airline document serializes this check with deactivation.
        const airline = await this.airlines
          .updateOne(
            { _id: outbound.flight.airlineId, isActive: true },
            { $inc: { reservationRevision: 1 } },
            { session, timestamps: false },
          )
          .exec();
        if (!airline.matchedCount)
          throw new ConflictException('The airline is no longer active');

        await this.reserveLeg(outbound, seatedPassengers, session);
        if (prepared.return) {
          await this.reserveLeg(prepared.return, seatedPassengers, session);
        }
        const legs = [
          summary.outbound,
          ...(summary.return ? [summary.return] : []),
        ].map(({ flightId, cabinId, extraBaggage }) => ({
          flightId: new Types.ObjectId(flightId),
          cabinId: new Types.ObjectId(cabinId),
          extraBaggage,
        }));
        const hold = await new this.holds({
          ...scope,
          _id: bookingId,
          requestDigest,
          legs,
          seats: seatedPassengers,
          expiresAt: holdExpiresAt,
          status: FlightHoldStatus.HELD,
        }).save({ session });

        const booking = await new this.bookings({
          _id: bookingId,
          ...this.bookingSnapshot(prepared),
          userId: owner,
          holdId: bookingId.toHexString(),
          status: BookingStatus.PENDING_PAYMENT,
          holdExpiresAt,
        }).save({ session });

        return this.toResponse(hold, booking);
      });
    } catch (error) {
      // A competing request for the same key can win the unique index even
      // when the requests touched different flight documents.
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        const existing = await this.holds.findOne(scope).lean().exec();
        if (existing) return this.replay(existing, requestDigest);
      }
      throw error;
    }
  }

  private async reserveLeg(
    { flight, cabin }: SelectedLeg,
    seats: number,
    session: ClientSession,
  ): Promise<void> {
    const cabinId = new Types.ObjectId(cabin.id);
    const upcoming = upcomingScheduledFlight(new Date(Date.now()));
    const result = await this.flights
      .updateOne(
        {
          _id: flight._id,
          airlineId: flight.airlineId,
          ...upcoming,
          departureTime: {
            $eq: flight.departureTime,
            ...upcoming.departureTime,
          },
          arrivalTime: flight.arrivalTime,
          departureAirportId: flight.departureAirportId,
          arrivalAirportId: flight.arrivalAirportId,
          'cabins._id': cabinId,
          $expr: {
            $anyElementTrue: [
              {
                $map: {
                  input: '$cabins',
                  as: 'cabin',
                  in: {
                    $and: [
                      { $eq: ['$$cabin._id', cabinId] },
                      {
                        $gte: [
                          {
                            $subtract: [
                              '$$cabin.seatCount',
                              {
                                $add: [
                                  { $ifNull: ['$$cabin.heldSeats', 0] },
                                  { $ifNull: ['$$cabin.bookedSeats', 0] },
                                ],
                              },
                            ],
                          },
                          seats,
                        ],
                      },
                    ],
                  },
                },
              },
            ],
          },
        },
        {
          $inc: { 'cabins.$[cabin].heldSeats': seats },
          $set: { hasBooking: true },
        },
        { session, arrayFilters: [{ 'cabin._id': cabinId }] },
      )
      .exec();
    if (!result.matchedCount) {
      throw new ConflictException(
        'The flight changed or the selected cabin has insufficient seats',
      );
    }
  }

  private bookingSnapshot({
    outbound,
    summary,
    passengers,
  }: PreparedFlightPassengerDetails): Partial<FlightBooking> {
    return {
      airlineId: outbound.flight.airlineId,
      airlineName: summary.outbound.airline.name,
      flightId: outbound.flight._id,
      returnFlightId: summary.return
        ? new Types.ObjectId(summary.return.flightId)
        : null,
      cabinClass: summary.outbound.cabinClass,
      tripType: summary.tripType,
      flightNumber: summary.outbound.flightNumber,
      departureAirport: summary.outbound.departureAirport.iataCode,
      arrivalAirport: summary.outbound.arrivalAirport.iataCode,
      departureTimeZone: summary.outbound.departureAirport.timeZone,
      arrivalTimeZone: summary.outbound.arrivalAirport.timeZone,
      departureTime: summary.outbound.departureTime,
      arrivalTime: summary.outbound.arrivalTime,
      returnDepartureTime: summary.return?.departureTime ?? null,
      returnArrivalTime: summary.return?.arrivalTime ?? null,
      passengers: passengers.map(
        ({
          outboundExtraBagWeightsKg,
          returnExtraBagWeightsKg,
          ...passenger
        }) => {
          const weights = [
            ...outboundExtraBagWeightsKg,
            ...returnExtraBagWeightsKg,
          ];
          return {
            ...passenger,
            extraBags: weights.length,
            extraWeightKg: weights.reduce((sum, weight) => sum + weight, 0),
            seatNumber: null,
          };
        },
      ),
      basePrice: summary.basePrice,
      baggageFee: summary.baggageFee,
      totalAmount: summary.totalAmount,
      currency: summary.currency,
    };
  }

  private async replay(
    hold: FlightHold,
    requestDigest: string,
    session?: ClientSession,
  ): Promise<FlightHoldResponseDto> {
    if (hold.requestDigest !== requestDigest) {
      throw new ConflictException(
        'Idempotency-Key is already used for a different submission',
      );
    }
    if (
      hold.status !== FlightHoldStatus.HELD ||
      hold.expiresAt.getTime() <= Date.now()
    ) {
      throw new ConflictException(
        'This hold is no longer active. Use a new Idempotency-Key',
      );
    }
    const query = this.bookings
      .findOne({
        _id: hold._id,
        userId: hold.userId,
        status: BookingStatus.PENDING_PAYMENT,
      })
      .lean();
    if (session) query.session(session);
    const booking = await query.exec();
    if (!booking || hold.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException(
        'This hold is no longer active. Use a new Idempotency-Key',
      );
    }
    const flights = this.flights.countDocuments({
      _id: { $in: hold.legs.map(({ flightId }) => flightId) },
      ...upcomingScheduledFlight(new Date(Date.now())),
    });
    if (session) flights.session(session);
    if (
      (await flights.exec()) !== hold.legs.length ||
      hold.expiresAt.getTime() <= Date.now()
    ) {
      throw new ConflictException(
        'This hold is no longer active. Use a new Idempotency-Key',
      );
    }
    return this.toResponse(hold, booking);
  }

  private toResponse(
    hold: FlightHold,
    booking: FlightBooking,
  ): FlightHoldResponseDto {
    return {
      bookingId: hold._id.toHexString(),
      holdId: hold._id.toHexString(),
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: hold.expiresAt,
      seatedPassengers: hold.seats,
      basePrice: booking.basePrice,
      baggageFee: booking.baggageFee,
      totalAmount: booking.totalAmount,
      currency: booking.currency,
    };
  }

  private digest({
    outbound,
    return: returnLeg,
    passengers,
  }: SubmitFlightPassengerDetailsDto): string {
    return createHash('sha256')
      .update(
        JSON.stringify([
          [outbound.flightId.toLowerCase(), outbound.cabinId.toLowerCase()],
          returnLeg && [
            returnLeg.flightId.toLowerCase(),
            returnLeg.cabinId.toLowerCase(),
          ],
          passengers.map((person) => [
            person.firstName,
            person.lastName,
            person.dateOfBirth,
            person.type,
            person.passportNumber,
            person.outboundExtraBagWeightsKg ?? [],
            person.returnExtraBagWeightsKg ?? [],
          ]),
        ]),
      )
      .digest('hex');
  }
}
