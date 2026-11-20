import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { assertModeratorOf } from '../auth/utils/moderator.util';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { FlightStatus, ProviderType } from '../common/enums';
import type {
  CreateFlightCabinDto,
  FlightCabinResponseDto,
  UpdateFlightCabinDto,
} from './dto/flight-cabin.dto';
import {
  effectiveFlightStatus,
  upcomingScheduledFlight,
} from './flight-read.util';
import type { FlightCabin } from './schemas/flight-cabin.schema';
import { Flight } from './schemas/flight.schema';

type CabinWriteResult = Pick<Flight, 'cabins'>;

@Injectable()
export class FlightCabinsService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    private readonly config: ConfigService,
  ) {}

  async create(
    flightId: Types.ObjectId,
    dto: CreateFlightCabinDto,
    user: AuthUser,
  ): Promise<FlightCabinResponseDto> {
    const airlineId = await this.requireScheduledFlight(flightId, user);
    const cabin: FlightCabin = {
      _id: new Types.ObjectId(),
      cabinClass: dto.cabinClass,
      seatCount: dto.seatCount,
      price: dto.price,
      currency:
        this.config.get<string>('PLATFORM_CURRENCY')?.trim().toUpperCase() ||
        APP_CONSTANTS.PLATFORM_CURRENCY,
      freeBaggageCount: dto.freeBaggageCount,
      maxBagWeightKg: dto.maxBagWeightKg,
      bookedSeats: 0,
      heldSeats: 0,
    };
    const updated = await this.flights
      .findOneAndUpdate(
        {
          _id: flightId,
          airlineId,
          ...upcomingScheduledFlight(new Date(Date.now())),
          'cabins.cabinClass': { $ne: cabin.cabinClass },
        },
        { $push: { cabins: cabin } },
        { returnDocument: 'after', runValidators: true },
      )
      .select('cabins')
      .lean<CabinWriteResult>()
      .exec();

    if (!updated) {
      await this.requireScheduledFlight(flightId, user);
      throw new ConflictException(
        'A cabin of this class already exists on this flight',
      );
    }
    return this.cabinResponse(updated, cabin._id);
  }

  async update(
    flightId: Types.ObjectId,
    cabinId: Types.ObjectId,
    dto: UpdateFlightCabinDto,
    user: AuthUser,
  ): Promise<FlightCabinResponseDto> {
    const airlineId = await this.requireScheduledFlight(flightId, user);
    const changes: Record<string, number> = {};
    for (const field of [
      'seatCount',
      'price',
      'freeBaggageCount',
      'maxBagWeightKg',
    ] as const) {
      const value = dto[field];
      if (value !== undefined) changes[`cabins.$.${field}`] = value;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException(
        'Provide at least one editable cabin field',
      );
    }

    // Check the sum for the same cabin selected by the positional update.
    // MongoDB rechecks this predicate if a concurrent operation changes the flight.
    const capacityFilter =
      dto.seatCount === undefined
        ? {}
        : {
            seatAssignments: {
              $not: { $elemMatch: { cabinId, slot: { $gt: dto.seatCount } } },
            },
            $expr: {
              $anyElementTrue: [
                {
                  $map: {
                    input: { $ifNull: ['$cabins', []] },
                    as: 'cabin',
                    in: {
                      $and: [
                        { $eq: ['$$cabin._id', cabinId] },
                        {
                          $lte: [
                            {
                              $add: [
                                { $ifNull: ['$$cabin.bookedSeats', 0] },
                                { $ifNull: ['$$cabin.heldSeats', 0] },
                              ],
                            },
                            dto.seatCount,
                          ],
                        },
                      ],
                    },
                  },
                },
              ],
            },
          };

    const updated = await this.flights
      .findOneAndUpdate(
        {
          _id: flightId,
          airlineId,
          ...upcomingScheduledFlight(new Date(Date.now())),
          'cabins._id': cabinId,
          ...capacityFilter,
        },
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .select('cabins')
      .lean<CabinWriteResult>()
      .exec();

    if (!updated) {
      await this.requireScheduledFlight(flightId, user);
      if (
        !(await this.flights.exists({
          _id: flightId,
          airlineId,
          'cabins._id': cabinId,
        }))
      ) {
        throw new NotFoundException('Cabin not found on this flight');
      }
      throw new ConflictException(
        'Capacity must cover booked and held seats and all assigned seat numbers',
      );
    }
    return this.cabinResponse(updated, cabinId);
  }

  private async requireScheduledFlight(
    flightId: Types.ObjectId,
    user: AuthUser,
  ): Promise<Types.ObjectId> {
    const flight = await this.flights
      .findById(flightId)
      .select('airlineId status departureTime')
      .lean<Pick<Flight, 'airlineId' | 'status' | 'departureTime'>>()
      .exec();
    if (!flight) throw new NotFoundException('Flight not found');

    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);
    if (
      effectiveFlightStatus(flight, new Date(Date.now())) !==
      FlightStatus.SCHEDULED
    ) {
      throw new ConflictException(
        'Cabins can only be configured on scheduled flights',
      );
    }
    return flight.airlineId;
  }

  private cabinResponse(
    flight: CabinWriteResult,
    cabinId: Types.ObjectId,
  ): FlightCabinResponseDto {
    const cabin = flight.cabins.find((value) => value._id.equals(cabinId));
    if (!cabin) throw new NotFoundException('Cabin not found on this flight');

    return {
      id: cabin._id.toHexString(),
      cabinClass: cabin.cabinClass,
      seatCount: cabin.seatCount,
      price: cabin.price,
      currency: cabin.currency,
      freeBaggageCount: cabin.freeBaggageCount,
      maxBagWeightKg: cabin.maxBagWeightKg,
      bookedSeats: cabin.bookedSeats ?? 0,
      heldSeats: cabin.heldSeats ?? 0,
    };
  }
}
