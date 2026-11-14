import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Hotel } from './schemas/hotel.schema';
import { Room } from '../rooms/schemas/room.schema';
import {
  RoomNight,
  RoomNightStatus,
} from '../hotel-holds/schemas/room-night.schema';
import { isValidDateOnly, rangesOverlap, todayUtc } from '../rooms/date-range.util';
import { HotelSortBy, SearchHotelsDto, SortOrder } from './dto/search-hotels.dto';

const PAGE_SIZE = 10;
const MAX_NIGHTS = 366;

// true if the sorted-or-not ranges together cover every night of [from, to).
// Adjacent ranges (one ends where the next starts) count as one.
function covers(ranges: { from: string; to: string }[], from: string, to: string): boolean {
  const sorted = [...ranges].sort((a, b) => (a.from < b.from ? -1 : 1));
  let reach = from;
  for (const r of sorted) {
    if (r.from <= reach && r.to > reach) reach = r.to;
    if (reach >= to) return true;
  }
  return reach >= to;
}

function nightsBetween(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) /
      86400000,
  );
}

@Injectable()
export class HotelSearchService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(RoomNight.name) private readonly roomNightModel: Model<RoomNight>,
  ) {}

  // HTL-11 / HTL-12. Also called by M6 (ITN-25) for itinerary hotel search.
  async search(dto: SearchHotelsDto) {
    const { checkIn, checkOut, guests } = dto;
    const roomsWanted = dto.rooms ?? 1;
    const page = dto.page ?? 1;

    if (!dto.city && !dto.country) {
      throw new BadRequestException('Provide a city or a country');
    }
    if (!isValidDateOnly(checkIn) || !isValidDateOnly(checkOut)) {
      throw new BadRequestException('checkIn and checkOut must be real dates in YYYY-MM-DD format');
    }
    if (checkOut <= checkIn) {
      throw new BadRequestException('checkOut must be after checkIn');
    }
    if (checkIn < todayUtc()) {
      throw new BadRequestException('checkIn must not be in the past');
    }
    const nights = nightsBetween(checkIn, checkOut);
    if (nights > MAX_NIGHTS) {
      throw new BadRequestException(`The stay must not be longer than ${MAX_NIGHTS} nights`);
    }
    if (dto.minPrice !== undefined && dto.maxPrice !== undefined && dto.minPrice > dto.maxPrice) {
      throw new BadRequestException('minPrice must not be greater than maxPrice');
    }

    // 1. active hotels in the city / country, with the minimum rating
    const hotelFilter: Record<string, any> = { isActive: true };
    if (dto.city) hotelFilter.city_id = dto.city;
    if (dto.country) hotelFilter.country_code = dto.country;
    if (dto.minRating !== undefined) hotelFilter.averageRating = { $gte: dto.minRating };

    const hotels = await this.hotelModel.find(hotelFilter).lean();
    if (hotels.length === 0) return this.emptyPage(page);

    // 2. active rooms whose bookable ranges cover the stay and are not blocked
    const rooms = (
      await this.roomModel
        .find({ hotelId: { $in: hotels.map((h) => h._id) }, isActive: true })
        .lean()
    ).filter(
      (room) =>
        covers(room.bookableRanges, checkIn, checkOut) &&
        !room.blockedRanges.some((b) => rangesOverlap(b, { from: checkIn, to: checkOut })),
    );
    if (rooms.length === 0) return this.emptyPage(page);

    // 3. drop rooms with a BOOKED or unexpired HELD night in the stay
    const reservedIds = new Set(
      (
        await this.roomNightModel.distinct('roomId', {
          roomId: { $in: rooms.map((r) => r._id) },
          night: { $gte: checkIn, $lt: checkOut },
          $or: [
            { status: RoomNightStatus.BOOKED },
            { status: RoomNightStatus.HELD, expiresAt: { $gt: new Date() } },
          ],
        })
      ).map((id) => String(id)),
    );
    const freeRooms = rooms.filter((r) => !reservedIds.has(String(r._id)));

    // 4. group free rooms by hotel
    const byHotel = new Map<string, typeof freeRooms>();
    for (const room of freeRooms) {
      const key = String(room.hotelId);
      if (!byHotel.has(key)) byHotel.set(key, []);
      byHotel.get(key)!.push(room);
    }

    // 5. a hotel qualifies if it has enough free rooms whose combined
    //    max occupancy covers the guests
    const results: any[] = [];
    for (const hotel of hotels) {
      const free = byHotel.get(String(hotel._id)) ?? [];
      if (free.length < roomsWanted) continue;

      const capacity = [...free]
        .sort((a, b) => b.maxOccupancy - a.maxOccupancy)
        .slice(0, roomsWanted)
        .reduce((sum, r) => sum + r.maxOccupancy, 0);
      if (capacity < guests) continue;

      // the hotel's price is its cheapest free room
      const pricePerNight = Math.min(...free.map((r) => r.pricePerNight));
      if (dto.minPrice !== undefined && pricePerNight < dto.minPrice) continue;
      if (dto.maxPrice !== undefined && pricePerNight > dto.maxPrice) continue;

      results.push({
        hotelId: hotel._id,
        name: hotel.name,
        city_id: hotel.city_id,
        country_code: hotel.country_code,
        starClass: hotel.starClass,
        averageRating: hotel.averageRating,
        ratingCount: hotel.ratingCount,
        photo: hotel.photos?.[0] ?? null,
        freeRooms: free.length,
        nights,
        pricePerNight,
        totalPrice: Math.round(pricePerNight * nights * 100) / 100,
      });
    }

    // 6. sort (default: name A-Z) and paginate
    const sign = (order: SortOrder) => (order === SortOrder.DESC ? -1 : 1);
    results.sort((a, b) => {
      let diff = 0;
      if (dto.sortBy === HotelSortBy.PRICE) {
        diff = (a.pricePerNight - b.pricePerNight) * sign(dto.order ?? SortOrder.ASC);
      } else if (dto.sortBy === HotelSortBy.RATING) {
        diff = (a.averageRating - b.averageRating) * sign(dto.order ?? SortOrder.DESC);
      }
      return diff !== 0 ? diff : String(a.name).localeCompare(String(b.name));
    });

    const total = results.length;
    return {
      data: results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      page,
      limit: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    };
  }

  private emptyPage(page: number) {
    return { data: [], page, limit: PAGE_SIZE, total: 0, totalPages: 0 };
  }
}