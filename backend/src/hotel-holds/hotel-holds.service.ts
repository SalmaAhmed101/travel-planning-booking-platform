import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Room } from '../rooms/schemas/room.schema';
import { isValidDateOnly, rangesOverlap, todayUtc } from '../rooms/date-range.util';
import { RoomNight, RoomNightStatus } from './schemas/room-night.schema';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { HotelBooking } from '../bookings/schemas/hotel-booking.schema';
import { BookingStatus } from '../common/enums';
import { covers, listNights } from './stay.util';

const HOLD_MINUTES = 10;
const MAX_NIGHTS = 366;

@Injectable()
export class HotelHoldsService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(RoomNight.name) private readonly roomNightModel: Model<RoomNight>,
    @InjectModel(HotelBooking.name) private readonly hotelBookingModel: Model<HotelBooking>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  // HTL-16 / HTL-18: hold all the requested rooms for 10 minutes, or none,
  // and create the user's Pending Payment booking (M5's schema) with the same _id,
  // so payment (PAY-01), "my reservations" (HTL-20) and cancellation (HTL-21) find it.
  async createHold(
    dto: CreateHotelBookingDto,
    userId: string,
    bookingId: Types.ObjectId = new Types.ObjectId(),
  ) {
    const { checkIn, checkOut } = dto;

    if (!isValidDateOnly(checkIn) || !isValidDateOnly(checkOut)) {
      throw new BadRequestException('checkIn and checkOut must be real dates in YYYY-MM-DD format');
    }
    if (checkOut <= checkIn) {
      throw new BadRequestException('checkOut must be after checkIn');
    }
    if (checkIn < todayUtc()) {
      throw new BadRequestException('checkIn must not be in the past');
    }
    const nights = listNights(checkIn, checkOut);
    if (nights.length > MAX_NIGHTS) {
      throw new BadRequestException(`The stay must not be longer than ${MAX_NIGHTS} nights`);
    }

    const roomIds = dto.rooms.map((r) => r.roomId.toLowerCase());
    if (new Set(roomIds).size !== roomIds.length) {
      throw new BadRequestException('The same room appears more than once');
    }

    const adults = dto.rooms.reduce((sum, r) => sum + r.adults, 0);
    if (adults < 1) {
      throw new BadRequestException('At least one adult is required');
    }

    const hotelId = new Types.ObjectId(dto.hotelId);
    const hotel = await this.hotelModel
      .findOne({ _id: hotelId, isActive: true })
      .select('name')
      .lean<{ name: string }>();
    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    // all rooms must belong to this hotel and be active
    const rooms = await this.loadRooms(hotelId, roomIds);
    const byId = new Map(rooms.map((r) => [String(r._id), r]));

    // guests per room must fit the room
    for (const guest of dto.rooms) {
      const room = byId.get(guest.roomId.toLowerCase())!;
      const count = guest.adults + (guest.childrenAges?.length ?? 0);
      if (count > room.maxOccupancy) {
        throw new BadRequestException(
          `Room ${room.roomNumber} holds at most ${room.maxOccupancy} guests`,
        );
      }
    }

    this.assertOpen(rooms, checkIn, checkOut);

    // price snapshot per room
    const guestsByRoom = new Map(dto.rooms.map((g) => [g.roomId.toLowerCase(), g]));
    const heldRooms = rooms.map((room) => {
      const guest = guestsByRoom.get(String(room._id))!;
      return {
        roomId: room._id,
        roomNumber: room.roomNumber,
        type: room.type,
        pricePerNight: room.pricePerNight,
        nights: nights.length,
        subtotal: Math.round(room.pricePerNight * nights.length * 100) / 100,
        adults: guest.adults,
        childrenAges: guest.childrenAges ?? [],
      };
    });
    const totalPrice =
      Math.round(heldRooms.reduce((sum, r) => sum + r.subtotal, 0) * 100) / 100;

    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        // look at the rooms again inside the transaction
        const fresh = await this.loadRooms(hotelId, roomIds, session);
        this.assertOpen(fresh, checkIn, checkOut);

        // free the nights whose old hold has expired
        await this.roomNightModel.deleteMany(
          {
            roomId: { $in: fresh.map((r) => r._id) },
            night: { $in: nights },
            status: RoomNightStatus.HELD,
            expiresAt: { $lte: new Date() },
          },
          { session },
        );

        // the unique index (roomId, night) rejects any night already taken
        const rows = fresh.flatMap((room) =>
          nights.map((night) => ({
            roomId: room._id,
            hotelId,
            night,
            status: RoomNightStatus.HELD,
            bookingId,
            expiresAt,
          })),
        );
        await this.roomNightModel.insertMany(rows, { session });

        // the booking is created in the same transaction: both exist, or neither
        await this.hotelBookingModel.create(
          [
            {
              _id: bookingId,
              userId: new Types.ObjectId(userId),
              hotelId,
              hotelName: hotel.name,
              holdId: bookingId.toHexString(),
              status: BookingStatus.PENDING_PAYMENT,
              checkIn,
              checkOut,
              checkInDate: new Date(`${checkIn}T00:00:00.000Z`),
              checkOutDate: new Date(`${checkOut}T00:00:00.000Z`),
              nights: nights.length,
              rooms: heldRooms,
              totalAmount: totalPrice,
              holdExpiresAt: expiresAt,
            },
          ],
          { session },
        );
      });
    } catch (err: any) {
      const duplicate =
        err?.code === 11000 ||
        err?.writeErrors?.some?.((w: any) => w?.err?.code === 11000) ||
        /E11000/.test(String(err?.message));
      if (duplicate) {
        throw new ConflictException('One or more rooms are no longer available for these dates');
      }
      throw err;
    } finally {
      await session.endSession();
    }

    return {
      bookingId,
      status: BookingStatus.PENDING_PAYMENT,
      holdStatus: 'HELD',
      hotelId,
      checkIn,
      checkOut,
      nights: nights.length,
      expiresAt,
      rooms: heldRooms,
      totalPrice,
    };
  }

  private async loadRooms(hotelId: Types.ObjectId, roomIds: string[], session?: ClientSession) {
    const query = this.roomModel.find({
      _id: { $in: roomIds.map((id) => new Types.ObjectId(id)) },
      hotelId,
      isActive: true,
    });
    if (session) query.session(session);
    const rooms = await query.lean();
    if (rooms.length !== roomIds.length) {
      throw new NotFoundException(
        'One or more rooms were not found in this hotel or are not active',
      );
    }
    return rooms;
  }

  // every night inside the bookable ranges and no blocked range overlapping
  private assertOpen(
    rooms: { roomNumber: string; bookableRanges: any[]; blockedRanges: any[] }[],
    checkIn: string,
    checkOut: string,
  ) {
    for (const room of rooms) {
      const open =
        covers(room.bookableRanges, checkIn, checkOut) &&
        !room.blockedRanges.some((b) => rangesOverlap(b, { from: checkIn, to: checkOut }));
      if (!open) {
        throw new ConflictException(`Room ${room.roomNumber} is not available for these dates`);
      }
    }
  }
}