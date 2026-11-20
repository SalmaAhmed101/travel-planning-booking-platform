import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, Types } from 'mongoose';
import { AirlinesService } from '../airlines/airlines.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { assertModeratorOf } from '../auth/utils/moderator.util';
import { FlightBooking } from '../bookings/schemas/flight-booking.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { BookingStatus, FlightStatus, ProviderType } from '../common/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import type { CreateFlightDto } from './dto/create-flight.dto';
import type { FlightResponseDto } from './dto/flight-response.dto';
import type { UpdateFlightDto } from './dto/update-flight.dto';
import {
  effectiveFlightStatus,
  upcomingScheduledFlight,
} from './flight-read.util';
import { parseAirportTime } from './flight-time.util';
import { Flight } from './schemas/flight.schema';

type FlightAirport = { _id: Types.ObjectId; time_zone: string };
type Schedule = Pick<
  Flight,
  | 'departureAirportId'
  | 'arrivalAirportId'
  | 'departureTime'
  | 'arrivalTime'
  | 'departureLocalDate'
>;

@Injectable()
export class FlightsService implements OnModuleInit {
  private readonly logger = new Logger(FlightsService.name);

  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    private readonly airlines: AirlinesService,
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    // Await the database constraint before the app accepts flight creation requests.
    await this.flights.createIndexes();
  }

  async create(
    dto: CreateFlightDto,
    user: AuthUser,
  ): Promise<FlightResponseDto> {
    if (
      user.providerType !== ProviderType.AIRLINE ||
      !user.providerId ||
      !Types.ObjectId.isValid(user.providerId)
    ) {
      throw new ForbiddenException(
        'An airline assignment is required to create flights',
      );
    }

    const airlineId = new Types.ObjectId(user.providerId);
    await this.airlines.findOne(airlineId.toHexString());

    const departureAirportId = new Types.ObjectId(dto.departureAirportId);
    const arrivalAirportId = new Types.ObjectId(dto.arrivalAirportId);
    const { departureAirport, arrivalAirport } = await this.findAirports(
      departureAirportId,
      arrivalAirportId,
    );
    const departure = parseAirportTime(
      dto.departureDateTime,
      departureAirport.time_zone,
      'Departure',
    );
    const arrival = parseAirportTime(
      dto.arrivalDateTime,
      arrivalAirport.time_zone,
      'Arrival',
    );
    this.validateSchedule(departure.utc, arrival.utc);

    try {
      return this.toResponse(
        await this.flights.create({
          airlineId,
          flightNumber: dto.flightNumber,
          departureAirportId,
          arrivalAirportId,
          departureTime: departure.utc,
          arrivalTime: arrival.utc,
          departureLocalDate: departure.localDate,
        }),
      );
    } catch (error) {
      this.rethrowWriteError(error);
    }
  }

  async update(
    id: Types.ObjectId,
    dto: UpdateFlightDto,
    user: AuthUser,
  ): Promise<FlightResponseDto> {
    const current = await this.findAssignedFlight(id, user);
    if (current.status !== FlightStatus.SCHEDULED) {
      throw new ConflictException('Only scheduled flights can be edited');
    }

    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException(
        'Provide at least one editable flight field',
      );
    }

    const next = await this.applySchedulePatch(current, dto);
    const airportsChanged =
      !next.departureAirportId.equals(current.departureAirportId) ||
      !next.arrivalAirportId.equals(current.arrivalAirportId);
    if (airportsChanged && (await this.bookings.exists(this.bookingLegs(id)))) {
      throw new ConflictException(
        'Airports cannot be changed after a booking exists',
      );
    }

    // Match the schedule that was validated, and check current inventory in
    // the write so a concurrent flight or hold update cannot invalidate it.
    const writeTime = new Date(Date.now());
    const upcoming = upcomingScheduledFlight(writeTime);
    this.validateSchedule(next.departureTime, next.arrivalTime, writeTime);
    const filter = {
      _id: id,
      airlineId: current.airlineId,
      ...upcoming,
      departureAirportId: current.departureAirportId,
      arrivalAirportId: current.arrivalAirportId,
      departureTime: { $eq: current.departureTime, ...upcoming.departureTime },
      arrivalTime: current.arrivalTime,
      departureLocalDate: current.departureLocalDate,
      ...(airportsChanged && {
        hasBooking: { $ne: true },
        $nor: [
          { 'cabins.bookedSeats': { $gt: 0 } },
          { 'cabins.heldSeats': { $gt: 0 } },
        ],
      }),
    };

    const updated = await this.flights
      .findOneAndUpdate(
        filter,
        { $set: next },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .lean()
      .exec()
      .catch((error: unknown) => this.rethrowWriteError(error));
    if (!updated) {
      throw new ConflictException(
        airportsChanged
          ? 'Flight changed or now has booked or held seats; reload the flight'
          : 'Flight schedule or status changed; reload the flight',
      );
    }

    const response = this.toResponse(updated);
    if (
      updated.departureTime.getTime() !== current.departureTime.getTime() ||
      updated.arrivalTime.getTime() !== current.arrivalTime.getTime()
    ) {
      await this.notifyScheduleChange(response, id);
    }
    return response;
  }

  async cancel(
    id: Types.ObjectId,
    reason: string | undefined,
    user: AuthUser,
  ): Promise<FlightResponseDto> {
    const current = await this.findAssignedFlight(id, user);
    if (current.status !== FlightStatus.SCHEDULED) {
      throw new ConflictException(
        'Only upcoming scheduled flights can be cancelled',
      );
    }

    const cancelled = await this.flights
      .findOneAndUpdate(
        {
          _id: id,
          airlineId: current.airlineId,
          ...upcomingScheduledFlight(new Date(Date.now())),
        },
        { $set: { status: FlightStatus.CANCELLED } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
    if (!cancelled) {
      throw new ConflictException(
        'Flight is no longer eligible for cancellation',
      );
    }

    const response = this.toResponse(cancelled);
    // Booking updates, hold release, refunds and passenger notifications belong
    // to the existing listener. Only the caller that changed status dispatches it.
    try {
      const listeners = await this.events.emitAsync(
        APP_CONSTANTS.EVENTS.FLIGHT_CANCELLED,
        { flightId: response.id, ...(reason !== undefined && { reason }) },
      );
      if (listeners.length === 0) {
        this.logger.warn(
          `No cancellation listener registered for flight ${response.id}`,
        );
      }
    } catch {
      this.logger.error(
        `Cancellation event failed after saving flight ${response.id}`,
      );
    }
    return response;
  }

  async findAssignedFlight(id: Types.ObjectId, user: AuthUser) {
    const flight = await this.flights.findById(id).lean().exec();
    if (!flight) throw new NotFoundException('Flight not found');
    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);
    return {
      ...flight,
      status: effectiveFlightStatus(flight, new Date(Date.now())),
    };
  }

  private async applySchedulePatch(
    current: Schedule,
    dto: UpdateFlightDto,
  ): Promise<Schedule> {
    const departureAirportId = dto.departureAirportId
      ? new Types.ObjectId(dto.departureAirportId)
      : current.departureAirportId;
    const arrivalAirportId = dto.arrivalAirportId
      ? new Types.ObjectId(dto.arrivalAirportId)
      : current.arrivalAirportId;
    if (
      !departureAirportId.equals(current.departureAirportId) &&
      !dto.departureDateTime
    ) {
      throw new BadRequestException(
        'departureDateTime is required when changing the departure airport',
      );
    }
    if (
      !arrivalAirportId.equals(current.arrivalAirportId) &&
      !dto.arrivalDateTime
    ) {
      throw new BadRequestException(
        'arrivalDateTime is required when changing the arrival airport',
      );
    }

    const { departureAirport, arrivalAirport } = await this.findAirports(
      departureAirportId,
      arrivalAirportId,
    );
    const departure = dto.departureDateTime
      ? parseAirportTime(
          dto.departureDateTime,
          departureAirport.time_zone,
          'Departure',
        )
      : { utc: current.departureTime, localDate: current.departureLocalDate };
    const arrivalTime = dto.arrivalDateTime
      ? parseAirportTime(
          dto.arrivalDateTime,
          arrivalAirport.time_zone,
          'Arrival',
        ).utc
      : current.arrivalTime;
    this.validateSchedule(departure.utc, arrivalTime);
    return {
      departureAirportId,
      arrivalAirportId,
      departureTime: departure.utc,
      arrivalTime,
      departureLocalDate: departure.localDate,
    };
  }

  private async findAirports(
    departureAirportId: Types.ObjectId,
    arrivalAirportId: Types.ObjectId,
  ) {
    if (departureAirportId.equals(arrivalAirportId)) {
      throw new BadRequestException(
        'Departure and arrival airports must be different',
      );
    }

    const airports = await this.airports
      .find({ _id: { $in: [departureAirportId, arrivalAirportId] } })
      .select('_id time_zone')
      .lean<FlightAirport[]>()
      .exec();
    const departureAirport = airports.find((airport) =>
      departureAirportId.equals(airport._id),
    );
    if (!departureAirport)
      throw new NotFoundException('Departure airport not found');
    const arrivalAirport = airports.find((airport) =>
      arrivalAirportId.equals(airport._id),
    );
    if (!arrivalAirport)
      throw new NotFoundException('Arrival airport not found');
    return { departureAirport, arrivalAirport };
  }

  private validateSchedule(
    departureTime: Date,
    arrivalTime: Date,
    now = new Date(Date.now()),
  ): void {
    if (departureTime <= now) {
      throw new BadRequestException('Departure time must be in the future');
    }
    if (arrivalTime.getTime() <= departureTime.getTime()) {
      throw new BadRequestException(
        'Arrival time must be after departure time',
      );
    }
  }

  private bookingLegs(id: Types.ObjectId) {
    return { $or: [{ flightId: id }, { returnFlightId: id }] };
  }

  private async notifyScheduleChange(
    flight: FlightResponseDto,
    id: Types.ObjectId,
  ): Promise<void> {
    try {
      const recipients = await this.bookings
        .distinct('userId', {
          ...this.bookingLegs(id),
          status: BookingStatus.CONFIRMED,
        })
        .exec();
      const deliveries = await Promise.allSettled(
        recipients.map(async (userId) =>
          this.notifications.notify(
            userId.toHexString(),
            'FLIGHT_SCHEDULE_CHANGED',
            {
              message: `The schedule for flight ${flight.flightNumber} has changed.`,
              flightId: flight.id,
              flightNumber: flight.flightNumber,
              departureTime: flight.departureTime.toISOString(),
              arrivalTime: flight.arrivalTime.toISOString(),
            },
          ),
        ),
      );
      if (deliveries.some((delivery) => delivery.status === 'rejected')) {
        this.logger.warn(
          `Schedule notification delivery failed for flight ${flight.id}`,
        );
      }
    } catch {
      this.logger.warn(
        `Could not look up schedule notification recipients for flight ${flight.id}`,
      );
    }
  }

  private toResponse(
    flight: Flight & { _id: Types.ObjectId },
  ): FlightResponseDto {
    return {
      id: flight._id.toHexString(),
      airlineId: flight.airlineId.toHexString(),
      flightNumber: flight.flightNumber,
      departureAirportId: flight.departureAirportId.toHexString(),
      arrivalAirportId: flight.arrivalAirportId.toHexString(),
      departureTime: flight.departureTime,
      arrivalTime: flight.arrivalTime,
      departureLocalDate: flight.departureLocalDate,
      status: effectiveFlightStatus(flight, new Date(Date.now())),
    };
  }

  private rethrowWriteError(error: unknown): never {
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      throw new ConflictException(
        'This airline already uses this flight number on the departure-local date',
      );
    }
    throw error;
  }
}
