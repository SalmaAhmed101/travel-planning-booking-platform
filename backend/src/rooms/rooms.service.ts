import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Room } from './schemas/room.schema';
import { CreateRoomDto } from './dto/create-room.dto';

@Injectable()
export class RoomsService {
  constructor(
    @InjectModel(Room.name) private readonly roomModel: Model<Room>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<Hotel>,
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
}