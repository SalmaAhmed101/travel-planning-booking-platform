import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, Types } from 'mongoose';
import { AirlinesService } from '../airlines/airlines.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { ProviderType } from '../common/enums';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import type { CreateFlightDto } from './dto/create-flight.dto';
import type { FlightResponseDto } from './dto/flight-response.dto';
import { parseAirportTime } from './flight-time.util';
import { Flight } from './schemas/flight.schema';

type FlightAirport = { _id: Types.ObjectId; time_zone: string };

@Injectable()
export class FlightsService implements OnModuleInit {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    private readonly airlines: AirlinesService,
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
    if (departure.utc.getTime() < Date.now()) {
      throw new BadRequestException('Departure time must not be in the past');
    }
    if (arrival.utc.getTime() <= departure.utc.getTime()) {
      throw new BadRequestException(
        'Arrival time must be after departure time',
      );
    }

    try {
      const flight = await this.flights.create({
        airlineId,
        flightNumber: dto.flightNumber,
        departureAirportId,
        arrivalAirportId,
        departureTime: departure.utc,
        arrivalTime: arrival.utc,
        departureLocalDate: departure.localDate,
      });
      return {
        id: flight._id.toHexString(),
        airlineId: flight.airlineId.toHexString(),
        flightNumber: flight.flightNumber,
        departureAirportId: flight.departureAirportId.toHexString(),
        arrivalAirportId: flight.arrivalAirportId.toHexString(),
        departureTime: flight.departureTime,
        arrivalTime: flight.arrivalTime,
        departureLocalDate: flight.departureLocalDate,
        status: flight.status,
      };
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException(
          'This airline already uses this flight number on the departure-local date',
        );
      }
      throw error;
    }
  }
}
