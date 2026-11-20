import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model, Types } from 'mongoose';
import type { PipelineStage } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { CabinClass, FlightStatus } from '../common/enums';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import type {
  FlightSearchPageDto,
  FlightSearchResultDto,
  RoundTripFlightSearchPageDto,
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

type FlightPairRow = FlightRow & { returnLeg: FlightRow };
type SearchFacet<T> = { data: T[]; count: { total: number }[] };
type LegStage = Exclude<PipelineStage, PipelineStage.Merge | PipelineStage.Out>;

interface SeatFilter {
  seats: number;
  cabinClass?: string;
  now: Date;
}

@Injectable()
export class FlightSearchService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
  ) {}

  async search(query: ItineraryFlightSearch): Promise<FlightSearchPageDto>;
  async search(
    query: SearchFlightsDto,
  ): Promise<FlightSearchPageDto | RoundTripFlightSearchPageDto>;
  async search(
    query: SearchFlightsDto | ItineraryFlightSearch,
  ): Promise<FlightSearchPageDto | RoundTripFlightSearchPageDto> {
    const { departureDate } = query;
    const returnDate = 'returnDate' in query ? query.returnDate : undefined;
    this.validateDate(departureDate, 'departureDate');
    if (returnDate !== undefined) this.validateDate(returnDate, 'returnDate');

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

    const seats = this.seatsRequired(query);
    const { cabinClass } = query;
    if (
      cabinClass !== undefined &&
      !Object.values(CabinClass).some((cabin) => cabin === cabinClass)
    ) {
      throw new BadRequestException('Unknown cabin class');
    }

    const { origin, destinations } = await this.resolveAirports(query);
    if (destinations.length === 0) {
      return { data: [], page, limit, total: 0, totalPages: 0 };
    }
    const filter = { seats, cabinClass, now: new Date(Date.now()) };
    const outbound = this.eligibleLeg(
      origin._id,
      destinations.map((airport) => airport._id),
      departureDate,
      filter,
    );
    if (returnDate !== undefined) {
      const [destination] = destinations;
      const result = await this.paginate<FlightPairRow>(
        [
          ...outbound,
          {
            $lookup: {
              from: this.flights.collection.name,
              let: {
                outboundArrival: '$arrivalTime',
                outboundAirline: '$airlineId',
              },
              pipeline: this.eligibleLeg(
                destination._id,
                [origin._id],
                returnDate,
                filter,
                true,
              ),
              as: 'returnLeg',
            },
          },
          { $unwind: '$returnLeg' },
        ],
        {
          departureTime: 1,
          _id: 1,
          'returnLeg.departureTime': 1,
          'returnLeg._id': 1,
        },
        page,
      );
      return {
        ...result,
        data: result.data.map((flight) => ({
          outbound: this.toResult(flight, origin, destination),
          return: this.toResult(flight.returnLeg, destination, origin),
        })),
      };
    }

    const airportsById = new Map(
      destinations.map((airport) => [String(airport._id), airport]),
    );
    const result = await this.paginate<FlightRow>(
      outbound,
      { departureTime: 1, _id: 1 },
      page,
    );
    const data = result.data.map((flight) => {
      const destination = airportsById.get(String(flight.arrivalAirportId));
      if (!destination)
        throw new Error('Flight search result has no matching arrival airport');
      return this.toResult(flight, origin, destination);
    });
    return { ...result, data };
  }

  private validateDate(
    value: string,
    field: 'departureDate' | 'returnDate',
  ): void {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      DateTime.fromISO(value, { zone: 'UTC' }).toISODate() !== value
    ) {
      throw new BadRequestException(
        `${field} must be a real date in YYYY-MM-DD format`,
      );
    }
  }

  private seatsRequired(
    query: SearchFlightsDto | ItineraryFlightSearch,
  ): number {
    const passengers = 'passengers' in query ? query.passengers : undefined;
    const { adults, children = 0, infants = 0 } = query;
    if (passengers !== undefined) {
      if (
        adults !== undefined ||
        query.children !== undefined ||
        query.infants !== undefined
      ) {
        throw new BadRequestException(
          'Use passengers or typed passenger counts, not both',
        );
      }
      if (!Number.isSafeInteger(passengers) || passengers < 1) {
        throw new BadRequestException(
          'passengers must be a positive whole number',
        );
      }
      return passengers;
    }

    if (adults === undefined || !Number.isSafeInteger(adults) || adults < 1) {
      throw new BadRequestException('Specify passengers or at least one adult');
    }
    const seats = adults + children;
    if (
      !Number.isSafeInteger(children) ||
      children < 0 ||
      !Number.isSafeInteger(infants) ||
      infants < 0 ||
      !Number.isSafeInteger(seats)
    ) {
      throw new BadRequestException(
        'Passenger counts must be supported whole numbers',
      );
    }
    if (infants > adults) {
      throw new BadRequestException('Infants cannot outnumber adults');
    }
    return seats;
  }

  private eligibleLeg(
    origin: Types.ObjectId,
    destinations: Types.ObjectId[],
    localDate: string,
    { seats, cabinClass, now }: SeatFilter,
    pairWithOutbound = false,
  ): LegStage[] {
    return [
      {
        $match: {
          departureAirportId: origin,
          arrivalAirportId: { $in: destinations },
          departureLocalDate: localDate,
          status: FlightStatus.SCHEDULED,
          departureTime: { $gt: now },
          ...(pairWithOutbound && {
            $expr: {
              $and: [
                { $gt: ['$departureTime', '$$outboundArrival'] },
                { $eq: ['$airlineId', '$$outboundAirline'] },
              ],
            },
          }),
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
                  { $gte: ['$$cabin.availableSeats', seats] },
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
    ];
  }

  private async paginate<T>(
    stages: PipelineStage[],
    sort: PipelineStage.Sort['$sort'],
    page: number,
  ) {
    const limit = APP_CONSTANTS.PAGE_SIZE;
    const [result] = await this.flights
      .aggregate<SearchFacet<T>>([
        ...stages,
        {
          $facet: {
            data: [
              { $sort: sort },
              { $skip: (page - 1) * limit },
              { $limit: limit },
            ],
            count: [{ $count: 'total' }],
          },
        },
      ])
      .exec();
    const total = result?.count[0]?.total ?? 0;
    return {
      data: result?.data ?? [],
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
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
