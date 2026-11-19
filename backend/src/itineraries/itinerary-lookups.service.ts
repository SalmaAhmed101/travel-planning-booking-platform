import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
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

// ─────────────────────────────────────────────────────────────────────────────
// ADAPTER for Member 3's FlightSearchService.search(dto).
// Their service is still a stub, so these field names are my best guess. When Member 3
// finalises their DTO, ONLY this function needs to change.
// ─────────────────────────────────────────────────────────────────────────────
function buildFlightSearchDto(params: {
  origin: string;
  destination?: string;
  destinationCity: string;
  departureDate: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass?: string;
  page?: number;
}) {
  return {
    origin: params.origin,
    destination: params.destination, // airport code, if the user gave one
    destinationCity: params.destinationCity, // city key of the first city of the itinerary
    departureDate: params.departureDate,
    adults: params.adults,
    children: params.children,
    infants: params.infants,
    cabinClass: params.cabinClass,
    page: params.page ?? 1,
  };
}

@Injectable()
export class ItineraryLookupsService {
  constructor(
    private readonly itinerariesService: ItinerariesService,
    private readonly hotelSearch: HotelSearchService,
    private readonly flightSearch: FlightSearchService,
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
    // check out the morning after the last day.
    const checkIn = group.startDate;
    const checkOut = addDays(group.endDate, 1);
    const guests = query.guests ?? 1;
    const rooms = query.rooms ?? 1;

    const searchDto: SearchHotelsDto = {
      city: group.city,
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
        nights: group.toDay - group.fromDay + 1,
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

    const departureDate = query.departureDate ?? it.startDate;
    if (!isValidDateOnly(departureDate)) {
      throw new BadRequestException(
        'departureDate must be a real date in YYYY-MM-DD format',
      );
    }

    const searchDto = buildFlightSearchDto({
      origin: query.origin,
      destination: query.destination,
      destinationCity: firstCity,
      departureDate,
      adults: query.adults ?? 1,
      children: query.children ?? 0,
      infants: query.infants ?? 0,
      cabinClass: query.cabinClass,
      page: query.page,
    });

    // Member 3's service (currently a stub that returns an empty page)
    const results = await this.flightSearch.search(searchDto);

    return {
      itineraryId: String(it._id),
      firstCity,
      searchedFor: searchDto, // shows exactly what was sent to the flight search
      results,
    };
  }
}
