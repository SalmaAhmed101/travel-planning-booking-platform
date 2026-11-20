import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model, Types } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { CabinClass, FlightStatus } from '../common/enums';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import type {
  FlightSearchPageDto,
  FlightSearchResultDto,
  SearchFlightsDto,
} from './dto/search-flights.dto';
import { Flight } from './schemas/flight.schema';

// ITN-26 already calls search with a destination airport or first-city key.
interface ItineraryFlightSearch {
  origin: string;
  destination?: string;
  destinationCity: string;
  departureDate: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass?: string;
  page?: number;
}

type AirportRow = Pick<
  Airport,
  'iata_code' | 'name' | 'city_id' | 'time_zone'
> & {
  _id: Types.ObjectId;
};

type FlightRow = Pick<
  Flight,
  | 'airlineId'
  | 'flightNumber'
  | 'arrivalAirportId'
  | 'departureTime'
  | 'arrivalTime'
  | 'departureLocalDate'
  | 'status'
> & {
  _id: Types.ObjectId;
  airline: FlightSearchResultDto['airline'];
  cabins: FlightSearchResultDto['cabins'];
};

type SearchFacet = { data: FlightRow[]; count: { total: number }[] };

@Injectable()
export class FlightSearchService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
  ) {}

  async search(
    query: SearchFlightsDto | ItineraryFlightSearch,
  ): Promise<FlightSearchPageDto> {
    const { departureDate } = query;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) ||
      DateTime.fromISO(departureDate, { zone: 'UTC' }).toISODate() !==
        departureDate
    ) {
      throw new BadRequestException(
        'departureDate must be a real date in YYYY-MM-DD format',
      );
    }
    const limit = APP_CONSTANTS.PAGE_SIZE;
    const page = query.page ?? 1;
    const skip = (page - 1) * limit;
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(skip)
    ) {
      throw new BadRequestException(
        'page must be a supported positive whole number',
      );
    }

    // ITN-26 passengers in the infant category do not occupy seats.
    const passengers =
      'passengers' in query ? query.passengers : query.adults + query.children;
    if (!Number.isSafeInteger(passengers) || passengers < 1) {
      throw new BadRequestException(
        'passengers must be a positive whole number',
      );
    }
    const cabinClass = 'cabinClass' in query ? query.cabinClass : undefined;
    if (
      cabinClass !== undefined &&
      !Object.values(CabinClass).some((cabin) => cabin === cabinClass)
    ) {
      throw new BadRequestException('Unknown cabin class');
    }

    const { origin, destinations } = await this.resolveAirports(query);
    const airportsById = new Map(
      destinations.map((airport) => [String(airport._id), airport]),
    );
    if (destinations.length === 0) {
      return { data: [], page, limit, total: 0, totalPages: 0 };
    }
    const [result] = await this.flights
      .aggregate<SearchFacet>([
        {
          $match: {
            departureAirportId: origin._id,
            arrivalAirportId: {
              $in: destinations.map((airport) => airport._id),
            },
            departureLocalDate: departureDate,
            status: FlightStatus.SCHEDULED,
            departureTime: { $gt: new Date(Date.now()) },
          },
        },
        {
          $set: {
            cabins: {
              $map: {
                input: { $ifNull: ['$cabins', []] },
                as: 'cabin',
                in: {
                  id: { $toString: '$$cabin._id' },
                  cabinClass: '$$cabin.cabinClass',
                  price: '$$cabin.price',
                  currency: '$$cabin.currency',
                  availableSeats: {
                    $subtract: [
                      '$$cabin.seatCount',
                      {
                        $add: [
                          { $ifNull: ['$$cabin.bookedSeats', 0] },
                          { $ifNull: ['$$cabin.heldSeats', 0] },
                        ],
                      },
                    ],
                  },
                },
              },
            },
          },
        },
        {
          $set: {
            cabins: {
              $filter: {
                input: '$cabins',
                as: 'cabin',
                cond: {
                  $and: [
                    { $gte: ['$$cabin.availableSeats', passengers] },
                    ...(cabinClass === undefined
                      ? []
                      : [{ $eq: ['$$cabin.cabinClass', cabinClass] }]),
                  ],
                },
              },
            },
          },
        },
        { $match: { 'cabins.0': { $exists: true } } },
        {
          $lookup: {
            from: this.airlines.collection.name,
            localField: 'airlineId',
            foreignField: '_id',
            pipeline: [
              { $match: { isActive: true } },
              { $project: { _id: 0, name: 1, code: 1 } },
            ],
            as: 'airline',
          },
        },
        { $unwind: '$airline' },
        {
          $facet: {
            data: [
              { $sort: { departureTime: 1, _id: 1 } },
              { $skip: skip },
              { $limit: limit },
            ],
            count: [{ $count: 'total' }],
          },
        },
      ])
      .exec();
    const total = result?.count[0]?.total ?? 0;
    const data = (result?.data ?? []).map((flight) => {
      const destination = airportsById.get(String(flight.arrivalAirportId));
      if (!destination)
        throw new Error('Flight search result has no matching arrival airport');
      return this.toResult(flight, origin, destination);
    });
    return { data, page, limit, total, totalPages: Math.ceil(total / limit) };
  }

  private async resolveAirports(
    query: SearchFlightsDto | ItineraryFlightSearch,
  ) {
    const originCode = query.origin.trim().toUpperCase();
    const destinationCode = query.destination?.trim().toUpperCase();
    const city = 'destinationCity' in query ? query.destinationCity : undefined;
    if (!destinationCode && !city) {
      throw new BadRequestException('Destination airport is required');
    }
    if (originCode === destinationCode) {
      throw new BadRequestException(
        'Origin and destination airports must be different',
      );
    }
    const destinationFilter = destinationCode
      ? { iata_code: destinationCode }
      : { city_id: city };
    const airports = await this.airports
      .find({ $or: [{ iata_code: originCode }, destinationFilter] })
      .select('_id iata_code name city_id time_zone')
      .lean<AirportRow[]>()
      .exec();
    const origin = airports.find((airport) => airport.iata_code === originCode);
    if (!origin) throw new NotFoundException('Origin airport not found');
    const destinations = airports.filter(
      (airport) =>
        !origin._id.equals(airport._id) &&
        (destinationCode
          ? airport.iata_code === destinationCode
          : airport.city_id === city),
    );
    if (destinationCode && destinations.length === 0) {
      throw new NotFoundException('Destination airport not found');
    }
    return { origin, destinations };
  }

  private toResult(
    flight: FlightRow,
    origin: AirportRow,
    destination: AirportRow,
  ): FlightSearchResultDto {
    const airportSummary = (airport: AirportRow) => ({
      id: airport._id.toHexString(),
      iataCode: airport.iata_code,
      name: airport.name,
      timeZone: airport.time_zone,
    });
    const localTime = (date: Date, airport: AirportRow) =>
      DateTime.fromJSDate(date, { zone: airport.time_zone }).toISO({
        suppressMilliseconds: true,
      }) ?? date.toISOString();
    return {
      id: flight._id.toHexString(),
      flightNumber: flight.flightNumber,
      airlineId: flight.airlineId.toHexString(),
      airline: flight.airline,
      status: flight.status,
      departureAirport: airportSummary(origin),
      arrivalAirport: airportSummary(destination),
      departureTime: flight.departureTime,
      arrivalTime: flight.arrivalTime,
      departureLocalDate: flight.departureLocalDate,
      departureLocalTime: localTime(flight.departureTime, origin),
      arrivalLocalTime: localTime(flight.arrivalTime, destination),
      cabins: flight.cabins,
    };
  }
}
