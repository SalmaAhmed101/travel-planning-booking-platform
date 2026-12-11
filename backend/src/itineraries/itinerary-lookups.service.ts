import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { FlightSearchService } from '../flights/flight-search.service';
import { HotelSearchService } from '../hotels/hotel-search.service';
import { SearchHotelsDto } from '../hotels/dto/search-hotels.dto';
import { ItinerariesService } from './itineraries.service';
import {
  ItineraryFlightsQueryDto,
  ItineraryHotelsQueryDto,
} from './dto/itinerary-lookups.dto';
import { ItineraryLean, buildCityGroups, buildDays } from './itinerary.mapper';
import { addDays, isValidDateOnly } from './utils/date.util';

// The input type is read straight from Member 3's method, so if they change a field
// TypeScript tells us at build time.
type FlightSearchInput = Parameters<FlightSearchService['search']>[0];

// ─────────────────────────────────────────────────────────────────────────────
// ADAPTER for Member 3's FlightSearchService.search(dto) (their SearchFlightsDto).
// This is the ONLY place that knows their field names. Optional fields are only
// included when the user actually sent them.
// ─────────────────────────────────────────────────────────────────────────────
function buildFlightSearchDto(p: {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: string;
  order?: string;
  page?: number;
}): FlightSearchInput {
  const dto: Record<string, unknown> = {
    origin: p.origin,
    destination: p.destination,
    departureDate: p.departureDate,
    adults: p.adults,
    children: p.children,
    infants: p.infants,
    page: p.page ?? 1,
  };
  if (p.returnDate) dto.returnDate = p.returnDate;
  if (p.cabinClass) dto.cabinClass = p.cabinClass;
  if (p.minPrice !== undefined) dto.minPrice = p.minPrice;
  if (p.maxPrice !== undefined) dto.maxPrice = p.maxPrice;
  if (p.sortBy) dto.sortBy = p.sortBy;
  if (p.order) dto.order = p.order;
  return dto as unknown as FlightSearchInput;
}

@Injectable()
export class ItineraryLookupsService {
  constructor(
    private readonly itinerariesService: ItinerariesService,
    private readonly hotelSearch: HotelSearchService,
    private readonly flightSearch: FlightSearchService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  // ───────────── ITN-25: hotels for a city group ─────────────

  async hotels(
    id: Types.ObjectId,
    userId: string,
    query: ItineraryHotelsQueryDto,
  ) {
    const it = (await this.itinerariesService.getOwned(
      String(id),
      userId,
    )) as ItineraryLean;

    const groups = buildCityGroups(buildDays(it));
    if (groups.length === 0) {
      throw new BadRequestException(
        'Add at least one day to the itinerary first',
      );
    }

    const number = query.group ?? 1;
    const group = groups[number - 1];
    if (!group) {
      throw new BadRequestException(
        `group must be between 1 and ${groups.length}`,
      );
    }

    // Each day of the group is a night in that city: check in on the first day,
    // check out the morning after the last day (unless overridden in query).
    const checkIn = query.checkIn ?? group.startDate;
    const checkOut = query.checkOut ?? addDays(group.endDate, 1);
    const guests = query.guests ?? 1;
    const rooms = query.rooms ?? 1;

    const searchDto: SearchHotelsDto = {
      city: group.city.trim().toLowerCase(),
      checkIn,
      checkOut,
      guests,
      rooms,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minRating: query.minRating,
      sortBy: query.sortBy,
      order: query.order,
      page: query.page ?? 1,
    };

    // Member 4's service: also validates the dates, so a past stay gives a 400
    const results = await this.hotelSearch.search(searchDto);
    const nights = Math.round(
      (new Date(`${checkOut}T00:00:00Z`).getTime() -
        new Date(`${checkIn}T00:00:00Z`).getTime()) /
        86_400_000,
    );

    return {
      itineraryId: String(it._id),
      cityGroup: {
        number,
        city: group.city,
        fromDay: group.fromDay,
        toDay: group.toDay,
      },
      stay: {
        checkIn,
        checkOut,
        nights,
        guests,
        rooms,
      },
      results,
    };
    
  }

  // ───────────── ITN-26: flights to the first city ─────────────

  async flights(
    id: Types.ObjectId,
    userId: string,
    query: ItineraryFlightsQueryDto,
  ) {
    const it = (await this.itinerariesService.getOwned(
      String(id),
      userId,
    )) as ItineraryLean;

    const days = buildDays(it);
    if (days.length === 0) {
      throw new BadRequestException(
        'Add at least one day to the itinerary first',
      );
    }
    const firstCity = days[0].city;

    // Light checks only; Member 3's service does the full validation
    const departureDate = query.departureDate ?? it.startDate;
    if (!isValidDateOnly(departureDate)) {
      throw new BadRequestException(
        'departureDate must be a real date in YYYY-MM-DD format',
      );
    }
    if (query.returnDate !== undefined) {
      if (!isValidDateOnly(query.returnDate)) {
        throw new BadRequestException(
          'returnDate must be a real date in YYYY-MM-DD format',
        );
      }
      if (query.returnDate < departureDate) {
        throw new BadRequestException(
          'returnDate must not be before departureDate',
        );
      }
    }
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException(
        'minPrice must not be greater than maxPrice',
      );
    }

    // Destination: the airport the user chose, or an airport of the first city
    let destination = query.destination;
    let candidateAirports: string[] = [];
    let destinationSource: 'query' | 'first-city-airports' = 'query';
    if (!destination) {
      const resolved = await this.resolveDestination(firstCity);
      destination = resolved.code;
      candidateAirports = resolved.candidates;
      destinationSource = 'first-city-airports';
    }

    const searchDto = buildFlightSearchDto({
      origin: query.origin,
      destination,
      departureDate,
      returnDate: query.returnDate,
      adults: query.adults ?? 1,
      children: query.children ?? 0,
      infants: query.infants ?? 0,
      cabinClass: query.cabinClass,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      sortBy: query.sortBy,
      order: query.order,
      page: query.page,
    });

    // Member 3's service (FLT-11, FLT-12, FLT-15). Its validation errors pass through.
    const results = await this.flightSearch.search(searchDto);

    return {
      itineraryId: String(it._id),
      firstCity,
      destinationSource,
      candidateAirports, // other airports of that city, if you want to try a different one
      searchedFor: searchDto, // exactly what was sent to the flight search
      results,
    };
  }

  // ───────────── helpers ─────────────

  // READ-ONLY lookup in the airports reference data (Member 1's collection):
  // which airport codes belong to this city? The field names are tolerant on purpose
  // (city_id / cityId / city and iataCode / iata_code / code) until the schema is confirmed.
  private async resolveDestination(
    city: string,
  ): Promise<{ code: string; candidates: string[] }> {
    const docs = await this.connection
      .collection('airports')
      .find({ $or: [{ city_id: city }, { cityId: city }, { city }] })
      .toArray();

    const codes = docs
      .map((d: any) =>
        String(d.iataCode ?? d.iata_code ?? d.code ?? '').toUpperCase(),
      )
      .filter((c) => /^[A-Z]{3}$/.test(c));
    const candidates = [...new Set(codes)].sort();

    if (candidates.length === 0) {
      throw new BadRequestException(
        `No airport found for the first city "${city}". Pass destination=<3-letter airport code>.`,
      );
    }
    return { code: candidates[0], candidates };
  }
}
