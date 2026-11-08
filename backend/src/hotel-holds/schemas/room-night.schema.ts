import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum RoomNightStatus {
  HELD = 'HELD',
  BOOKED = 'BOOKED',
}

// One row per room per night that is held or booked.
// The unique index (roomId, night) is what stops double booking.
@Schema({ timestamps: true })
export class RoomNight extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Room', required: true })
  roomId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Hotel', required: true })
  hotelId: Types.ObjectId;

  @Prop({ required: true }) // 'YYYY-MM-DD'
  night: string;

  @Prop({ type: String, enum: RoomNightStatus, required: true })
  status: RoomNightStatus;

  // the hotel reservation this night belongs to (also the "holdId" for release)
  @Prop({ type: Types.ObjectId, required: true, index: true })
  bookingId: Types.ObjectId;

  // only for HELD rows; removed when the hold becomes BOOKED
  @Prop({ type: Date })
  expiresAt?: Date;
}

export const RoomNightSchema = SchemaFactory.createForClass(RoomNight);
RoomNightSchema.index({ roomId: 1, night: 1 }, { unique: true });
RoomNightSchema.index({ hotelId: 1, night: 1 });