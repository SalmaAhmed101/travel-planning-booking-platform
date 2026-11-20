import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model, Types } from 'mongoose';
import type { PipelineStage } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { CabinClass } from '../common/enums';
import { Airport } from '../reference-data/schemas/reference-data.schema';
import {
  FlightSearchSortBy,
  FlightSearchSortOrder,
} from './dto/search-flights.dto';
import {
  activeFlightAirline,
  FLIGHT_DURATION_MS,
  flightCabinProjection,
  toFlightScheduleResponse,
  upcomingScheduledFlight,
} from './flight-read.util';
import type { FlightReadAirport, FlightScheduleRow } from './flight-read.util';
import type {
  FlightSearchPageDto,
  FlightSearchResultDto,
  RoundTripFlightSearchPageDto,
  SearchFlightsDto,
} from './dto/search-flights.dto';
import {
  FLIGHT_PRICE_MINOR_UNITS,
  flightSearchFareStages,
  isFlightSearchPrice,
} from './flight-search-price.util';
import type { FlightSearchPriceCriteria } from './flight-search-price.util';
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

type AirportRow = FlightReadAirport & Pick<Airport, 'city_id'>;

type FlightRow = FlightScheduleRow & {
  arrivalAirportId: Types.ObjectId;
  airline: FlightSearchResultDto['airline'];
  cabins: FlightSearchResultDto['cabins'];
};

type SelectedFare = { amountMinor: number; cabinId: string };
type SearchMetrics<TFare> = { searchFare?: TFare; searchDurationMs?: number };
type RankedFlightRow = FlightRow & SearchMetrics<SelectedFare>;
type FlightPairRow = FlightRow &
  SearchMetrics<SelectedFare & { returnCabinId: string }> & {
    returnLeg: FlightRow;
  };
type SearchFacet<T> = { data: T[]; count: { total: number }[] };
type LegStage = Exclude<PipelineStage, PipelineStage.Merge | PipelineStage.Out>;

interface SeatFilter {
  seats: number;
  cabinClass?: string;
  priceCurrency?: string;
  now: Date;
}

@Injectable()
export class FlightSearchService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    private readonly config: ConfigService,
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
    const options = 'destinationCity' in query ? undefined : query;
    const sortBy = options?.sortBy ?? FlightSearchSortBy.DEPARTURE_TIME;
    const order = options?.order ?? FlightSearchSortOrder.ASC;
    const direction = order === FlightSearchSortOrder.DESC ? -1 : 1;
    const price = this.priceCriteria(options);

    const { origin, destinations } = await this.resolveAirports(query);
    if (destinations.length === 0) {
      return { data: [], page, limit, total: 0, totalPages: 0 };
    }
    const filter = {
      seats,
      cabinClass,
      priceCurrency: price?.currency,
      now: new Date(Date.now()),
    };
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
          ...this.rankingStages(sortBy, price, true),
        ],
        this.sortKeys(sortBy, direction, true),
        page,
      );
      return {
        ...result,
        data: result.data.map((flight) => ({
          outbound: this.toResult(flight, origin, destination),
          return: this.toResult(flight.returnLeg, destination, origin),
          ...(price &&
            flight.searchFare && {
              searchFare: {
                amount:
                  flight.searchFare.amountMinor / FLIGHT_PRICE_MINOR_UNITS,
                currency: price.currency,
                outboundCabinId: flight.searchFare.cabinId,
                returnCabinId: flight.searchFare.returnCabinId,
              },
            }),
          ...(flight.searchDurationMs !== undefined && {
            durationMinutes: flight.searchDurationMs / 60_000,
          }),
        })),
      };
    }

    const airportsById = new Map(
      destinations.map((airport) => [String(airport._id), airport]),
    );
    const result = await this.paginate<RankedFlightRow>(
      [...outbound, ...this.rankingStages(sortBy, price, false)],
      this.sortKeys(sortBy, direction, false),
      page,
    );
    const data = result.data.map((flight) => {
      const destination = airportsById.get(String(flight.arrivalAirportId));
      if (!destination)
        throw new Error('Flight search result has no matching arrival airport');
      return {
        ...this.toResult(flight, origin, destination),
        ...(price &&
          flight.searchFare && {
            searchFare: {
              amount: flight.searchFare.amountMinor / FLIGHT_PRICE_MINOR_UNITS,
              currency: price.currency,
              cabinId: flight.searchFare.cabinId,
            },
          }),
        ...(flight.searchDurationMs !== undefined && {
          durationMinutes: flight.searchDurationMs / 60_000,
        }),
      };
    });
    return { ...result, data };
  }

  private priceCriteria(
    query?: SearchFlightsDto,
  ): FlightSearchPriceCriteria | undefined {
    const { minPrice, maxPrice, sortBy } = query ?? {};
    if (
      (minPrice !== undefined && !isFlightSearchPrice(minPrice)) ||
      (maxPrice !== undefined && !isFlightSearchPrice(maxPrice))
    ) {
      throw new BadRequestException(
        'Price bounds must be nonnegative amounts with up to two decimal places',
      );
    }
    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException(
        'minPrice must not be greater than maxPrice',
      );
    }
    if (
      minPrice === undefined &&
      maxPrice === undefined &&
      sortBy !== FlightSearchSortBy.PRICE
    ) {
      return undefined;
    }
    const currency =
      this.config.get<string>('PLATFORM_CURRENCY')?.trim().toUpperCase() ||
      APP_CONSTANTS.PLATFORM_CURRENCY.trim().toUpperCase();
    return {
      currency,
      minMinor:
        minPrice === undefined
          ? undefined
          : Math.round(minPrice * FLIGHT_PRICE_MINOR_UNITS),
      maxMinor:
        maxPrice === undefined
          ? undefined
          : Math.round(maxPrice * FLIGHT_PRICE_MINOR_UNITS),
    };
  }

  private rankingStages(
    sortBy: FlightSearchSortBy,
    price: FlightSearchPriceCriteria | undefined,
    roundTrip: boolean,
  ): PipelineStage[] {
    const stages = price ? flightSearchFareStages(price, roundTrip) : [];
    if (sortBy === FlightSearchSortBy.DURATION) {
      stages.push({
        $set: {
          searchDurationMs: roundTrip
            ? {
                $add: [
                  FLIGHT_DURATION_MS,
                  {
                    $subtract: [
                      '$returnLeg.arrivalTime',
                      '$returnLeg.departureTime',
                    ],
                  },
                ],
              }
            : FLIGHT_DURATION_MS,
        },
      });
    }
    return stages;
  }

  private sortKeys(
    sortBy: FlightSearchSortBy,
    direction: 1 | -1,
    roundTrip: boolean,
  ): PipelineStage.Sort['$sort'] {
    return {
      ...(sortBy === FlightSearchSortBy.PRICE && {
        'searchFare.amountMinor': direction,
      }),
      ...(sortBy === FlightSearchSortBy.DURATION && {
        searchDurationMs: direction,
      }),
      departureTime:
        sortBy === FlightSearchSortBy.DEPARTURE_TIME ? direction : 1,
      _id: 1,
      ...(roundTrip && { 'returnLeg.departureTime': 1, 'returnLeg._id': 1 }),
    };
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
    { seats, cabinClass, priceCurrency, now }: SeatFilter,
    pairWithOutbound = false,
  ): LegStage[] {
    return [
      {
        $match: {
          departureAirportId: origin,
          arrivalAirportId: { $in: destinations },
          departureLocalDate: localDate,
          ...upcomingScheduledFlight(now),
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
          cabins: flightCabinProjection(),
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
                  ...(priceCurrency === undefined
                    ? []
                    : [{ $eq: ['$$cabin.currency', priceCurrency] }]),
                ],
              },
            },
          },
        },
      },
      { $match: { 'cabins.0': { $exists: true } } },
      ...activeFlightAirline(this.airlines.collection.name),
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
    return {
      ...toFlightScheduleResponse(flight, origin, destination),
      airline: flight.airline,
      cabins: flight.cabins,
    };
  }
}
