import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

// Half-open range of nights [from, to): a stay checking in on `from`
// and out on `to` uses nights from ... to-1. Dates are 'YYYY-MM-DD'.
@Schema({ _id: false })
export class DateRange {
  @Prop({ required: true })
  from: string;

  @Prop({ required: true })
  to: string;

  @Prop()
  reason?: string; // used for blocked ranges
}
export const DateRangeSchema = SchemaFactory.createForClass(DateRange);

@Schema({ timestamps: true })
export class Room extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Hotel', required: true, index: true })
  hotelId: Types.ObjectId;

  // unique within the hotel (compound index below)
  @Prop({ required: true, trim: true })
  roomNumber: string;

  @Prop({ required: true, trim: true })
  type: string;

  @Prop({ required: true, min: 1 })
  beds: number;

  @Prop({ required: true, min: 1 })
  maxOccupancy: number;

  @Prop({ required: true, min: 0.01 })
  pricePerNight: number;

  // false = excluded from search and holds (HTL-06)
  @Prop({ default: true })
  isActive: boolean;

  // non-overlapping ranges when the room can be booked (HTL-04)
  @Prop({ type: [DateRangeSchema], default: [] })
  bookableRanges: DateRange[];

  // moderator-blocked ranges (HTL-06)
  @Prop({ type: [DateRangeSchema], default: [] })
  blockedRanges: DateRange[];
}

export const RoomSchema = SchemaFactory.createForClass(Room);
RoomSchema.index({ hotelId: 1, roomNumber: 1 }, { unique: true });