import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotel.schema';
import {
  RoomNight,
  RoomNightStatus,
} from '../hotel-holds/schemas/room-night.schema';
import { Room } from './schemas/room.schema';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { AddAvailabilityDto } from './dto/add-availability.dto';
import { assertValidRange, rangesOverlap, todayUtc } from './date-range.util';

@Injectable()
export class RoomsService {
  constructor(
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(RoomNight.name) private readonly roomNightModel: Model<RoomNight>,
  ) {}

  // HTL-03: a hotel moderator adds a room to their hotel
  async create(hotelId: Types.ObjectId, dto: CreateRoomDto): Promise<Room> {
    const hotelExists = await this.hotelModel.exists({ _id: hotelId });
    if (!hotelExists) {
      throw new NotFoundException('Hotel not found');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `hotelId`.

    try {
      return await this.roomModel.create({ ...dto, hotelId });
    } catch (err: any) {
      // unique index (hotelId, roomNumber)
      if (err?.code === 11000) {
        throw new ConflictException(
          `Room ${dto.roomNumber} already exists in this hotel`,
        );
      }
      throw err;
    }
  }

  // HTL-05: a hotel moderator edits beds, occupancy and price of a room
  async update(
    hotelId: Types.ObjectId,
    roomId: Types.ObjectId,
    dto: UpdateRoomDto,
  ): Promise<Room> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    // the room must belong to the hotel in the URL
    const room = await this.roomModel.findOne({ _id: roomId, hotelId });
    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `hotelId`.

    // Lowering occupancy could break existing reservations, so reject it while
    // the room has booked or actively held nights from today onward.
    if (dto.maxOccupancy !== undefined && dto.maxOccupancy < room.maxOccupancy) {
      const today = new Date().toISOString().slice(0, 10);
      const inUse = await this.roomNightModel.exists({
        roomId,
        night: { $gte: today },
        $or: [
          { status: RoomNightStatus.BOOKED },
          { status: RoomNightStatus.HELD, expiresAt: { $gt: new Date() } },
        ],
      });
      if (inUse) {
        throw new ConflictException(
          'Cannot lower max occupancy: the room has current or upcoming reservations',
        );
      }
    }

    // Price changes never touch existing reservations: bookings store their own
    // price snapshot (Phase 5), so nothing else to do here.
    room.set(dto);
    return room.save();
  }

  // HTL-04: a hotel moderator defines a date range when the room is bookable
  async addAvailability(
    hotelId: Types.ObjectId,
    roomId: Types.ObjectId,
    dto: AddAvailabilityDto,
  ): Promise<Room> {
    assertValidRange(dto.from, dto.to);

    if (dto.to <= todayUtc()) {
      throw new BadRequestException('The range must not be entirely in the past');
    }

    const room = await this.roomModel.findOne({ _id: roomId, hotelId });
    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `hotelId`.

    const clash = room.bookableRanges.find((r) => rangesOverlap(r, dto));
    if (clash) {
      throw new ConflictException(
        `Range overlaps an existing bookable range (${clash.from} to ${clash.to})`,
      );
    }

    room.bookableRanges.push({ from: dto.from, to: dto.to } as any);
    room.bookableRanges.sort((a, b) => (a.from < b.from ? -1 : 1));
    return room.save();
  }
}