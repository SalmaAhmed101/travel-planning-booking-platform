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
import {
  AvailabilityAction,
  UpdateAvailabilityDto,
} from './dto/update-availability.dto';
import { SetRoomStatusDto } from './dto/set-room-status.dto';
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
      const inUse = await this.hasActiveNights(roomId, todayUtc(), '9999-12-31');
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

  // HTL-05 / HTL-06: block dates, unblock dates, or remove a bookable range.
  // Blocking or removing is rejected if it overlaps a Confirmed or Pending
  // Payment reservation.
  async updateAvailability(
    hotelId: Types.ObjectId,
    roomId: Types.ObjectId,
    dto: UpdateAvailabilityDto,
  ): Promise<Room> {
    assertValidRange(dto.from, dto.to);

    const room = await this.roomModel.findOne({ _id: roomId, hotelId });
    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `hotelId`.

    switch (dto.action) {
      case AvailabilityAction.BLOCK: {
        if (dto.to <= todayUtc()) {
          throw new BadRequestException('The range must not be entirely in the past');
        }
        const clash = room.blockedRanges.find((r) => rangesOverlap(r, dto));
        if (clash) {
          throw new ConflictException(
            `Range overlaps an existing blocked range (${clash.from} to ${clash.to})`,
          );
        }
        await this.assertNoReservations(roomId, dto.from, dto.to, 'block these dates');

        room.blockedRanges.push({
          from: dto.from,
          to: dto.to,
          reason: dto.reason,
        } as any);
        room.blockedRanges.sort((a, b) => (a.from < b.from ? -1 : 1));
        break;
      }

      case AvailabilityAction.UNBLOCK: {
        const exists = room.blockedRanges.some(
          (r) => r.from === dto.from && r.to === dto.to,
        );
        if (!exists) {
          throw new NotFoundException(
            'Blocked range not found (from and to must match an existing blocked range exactly)',
          );
        }
        room.set(
          'blockedRanges',
          room.blockedRanges.filter((r) => !(r.from === dto.from && r.to === dto.to)),
        );
        break;
      }

      case AvailabilityAction.REMOVE_RANGE: {
        const exists = room.bookableRanges.some(
          (r) => r.from === dto.from && r.to === dto.to,
        );
        if (!exists) {
          throw new NotFoundException(
            'Bookable range not found (from and to must match an existing bookable range exactly)',
          );
        }
        await this.assertNoReservations(roomId, dto.from, dto.to, 'remove this range');

        room.set(
          'bookableRanges',
          room.bookableRanges.filter((r) => !(r.from === dto.from && r.to === dto.to)),
        );
        break;
      }
    }

    return room.save();
  }

  // HTL-06: deactivate a room (hidden from search and holds) or reactivate it.
  // Existing reservations are not touched.
  async setStatus(
    hotelId: Types.ObjectId,
    roomId: Types.ObjectId,
    dto: SetRoomStatusDto,
  ): Promise<Room> {
    const room = await this.roomModel.findOne({ _id: roomId, hotelId });
    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `hotelId`.

    room.isActive = dto.isActive;
    return room.save();
  }

  // HTL-06: delete a room, only if it was never reserved
  async remove(
    hotelId: Types.ObjectId,
    roomId: Types.ObjectId,
  ): Promise<{ deleted: true; id: string }> {
    const room = await this.roomModel.findOne({ _id: roomId, hotelId });
    if (!room) {
      throw new NotFoundException('Room not found in this hotel');
    }

    // TODO(ownership): once guards exist and we know how a moderator is linked
    // to a hotel, reject (404) if this moderator is not assigned to `hotelId`.

    // "Reserved" = a BOOKED night (even in the past, it is booking history) or
    // a HELD night that has not expired yet.
    const reserved = await this.roomNightModel.exists({
      roomId,
      $or: [
        { status: RoomNightStatus.BOOKED },
        { status: RoomNightStatus.HELD, expiresAt: { $gt: new Date() } },
      ],
    });
    if (reserved) {
      throw new ConflictException(
        'This room has reservations and cannot be deleted. Deactivate it instead with PATCH /hotels/:id/rooms/:roomId/status { "isActive": false }',
      );
    }

    // only expired holds can remain: remove them together with the room
    await this.roomNightModel.deleteMany({ roomId });
    await this.roomModel.deleteOne({ _id: roomId });
    return { deleted: true, id: roomId.toString() };
  }

  // true if the room has BOOKED nights, or unexpired HELD nights (Pending
  // Payment), in [from, to). Dates are 'YYYY-MM-DD', so string comparison works.
  private hasActiveNights(
    roomId: Types.ObjectId,
    from: string,
    to: string,
  ) {
    return this.roomNightModel.exists({
      roomId,
      night: { $gte: from, $lt: to },
      $or: [
        { status: RoomNightStatus.BOOKED },
        { status: RoomNightStatus.HELD, expiresAt: { $gt: new Date() } },
      ],
    });
  }

  // reservations in the past (finished stays) never block a change
  private async assertNoReservations(
    roomId: Types.ObjectId,
    from: string,
    to: string,
    what: string,
  ) {
    const today = todayUtc();
    const effectiveFrom = from < today ? today : from;
    if (effectiveFrom >= to) return;

    if (await this.hasActiveNights(roomId, effectiveFrom, to)) {
      throw new ConflictException(
        `Cannot ${what}: the room has a Confirmed or Pending Payment reservation in that period`,
      );
    }
  }
}