import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { RoomNight, RoomNightStatus } from './schemas/room-night.schema';

// Called by M5's booking and payment flow.
// holdId = the hotel booking's _id (RoomNight.bookingId).
@Injectable()
export class HotelInventoryService {
  constructor(
    @InjectModel(RoomNight.name) private readonly roomNightModel: Model<RoomNight>,
  ) {}

  // Payment succeeded: HELD nights become BOOKED.
  // holdData can be the hold id, or an object with holdId, bookingId or _id.
  async commitHold(holdData: any): Promise<any> {
    const raw =
      typeof holdData === 'string' || holdData instanceof Types.ObjectId
        ? holdData
        : holdData?.holdId ?? holdData?.bookingId ?? holdData?._id;
    if (!raw || !Types.ObjectId.isValid(String(raw))) {
      throw new BadRequestException('commitHold needs a valid hold id');
    }
    const bookingId = new Types.ObjectId(String(raw));

    const rows = await this.roomNightModel.find({ bookingId }).lean();
    if (rows.length === 0) {
      throw new ConflictException('Hold not found or already expired');
    }

    const now = new Date();
    const held = rows.filter((r) => r.status === RoomNightStatus.HELD);

    // an expired hold may already be taken over by someone else: never confirm it
    if (held.some((r) => !r.expiresAt || r.expiresAt <= now)) {
      throw new ConflictException('The hold has expired');
    }

    if (held.length > 0) {
      const result = await this.roomNightModel.updateMany(
        { bookingId, status: RoomNightStatus.HELD, expiresAt: { $gt: now } },
        { $set: { status: RoomNightStatus.BOOKED }, $unset: { expiresAt: 1 } },
      );
      if (result.modifiedCount !== held.length) {
        // the caller should call release(holdId) to clean up
        throw new ConflictException('The hold expired while confirming');
      }
    }

    return { holdId: bookingId.toString(), nights: rows.length, status: 'BOOKED' };
  }

  // Booking cancelled or expired: free every night of the hold (held or booked).
  async release(holdId: string): Promise<void> {
    if (!holdId || !Types.ObjectId.isValid(String(holdId))) return;
    await this.roomNightModel.deleteMany({ bookingId: new Types.ObjectId(String(holdId)) });
  }
}