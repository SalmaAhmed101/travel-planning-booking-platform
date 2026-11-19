import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { BookingStatus } from '../../common/enums';
import { APP_CONSTANTS } from '../../common/constants/app.constants';

export type HotelBookingDocument = HotelBooking & Document;

@Schema({ _id: false })
export class BookedRoomItem {
  @Prop({ type: Types.ObjectId, ref: 'Room', required: true })
  roomId: Types.ObjectId;

  @Prop({ type: String, trim: true, default: '' })
  roomNumber: string;

  @Prop({ type: String, trim: true, default: '' })
  type: string;

  @Prop({ type: Number, required: true, min: 0 })
  pricePerNight: number;

  @Prop({ type: Number, required: true, min: 1 })
  nights: number;

  @Prop({ type: Number, required: true, min: 0 })
  subtotal: number;

  @Prop({ type: Number, min: 1, default: 1 })
  adults: number;

  @Prop({ type: [Number], default: [] })
  childrenAges: number[];
}

export const BookedRoomItemSchema =
  SchemaFactory.createForClass(BookedRoomItem);

@Schema({ timestamps: true })
export class HotelBooking {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Hotel', required: true, index: true })
  hotelId: Types.ObjectId;

  @Prop({ type: String, trim: true, default: '' })
  hotelName: string;

  // Matches M4's RoomNight.bookingId (defaults to this document's _id)
  @Prop({ type: String, trim: true, default: null })
  holdId: string | null;

  // Unique confirmation reference generated after payment (HTL-17)
  @Prop({
    type: String,
    trim: true,
    uppercase: true,
    sparse: true,
    unique: true,
  })
  bookingReference?: string;

  @Prop({
    type: String,
    enum: BookingStatus,
    default: BookingStatus.PENDING_PAYMENT,
    index: true,
  })
  status: BookingStatus;

  // Date-only strings matching M4 HotelHoldsService ('YYYY-MM-DD')
  @Prop({ type: String, required: true })
  checkIn: string;

  @Prop({ type: String, required: true })
  checkOut: string;

  // UTC Dates for filtering, completion cron, and refund day-count math
  @Prop({ type: Date, required: true, index: true })
  checkInDate: Date;

  @Prop({ type: Date, required: true, index: true })
  checkOutDate: Date;

  @Prop({ type: Number, required: true, min: 1 })
  nights: number;

  @Prop({ type: [BookedRoomItemSchema], default: [] })
  rooms: BookedRoomItem[];

  @Prop({ type: Number, required: true, min: 0 })
  totalAmount: number;

  @Prop({
    type: String,
    uppercase: true,
    trim: true,
    default: () => APP_CONSTANTS.PLATFORM_CURRENCY,
  })
  currency: string;

  @Prop({ type: Date, default: null, index: true })
  holdExpiresAt: Date | null;

  // PAY-02: timestamped policy acceptance
  @Prop({ type: Boolean, default: false })
  policiesAccepted: boolean;

  @Prop({ type: Date, default: null })
  policiesAcceptedAt: Date | null;

  @Prop({ type: Object, default: null })
  acceptedPolicySnapshot: Record<string, any> | null;

  // Payment, lifecycle & cancellation metadata
  @Prop({ type: Types.ObjectId, ref: 'Payment', default: null })
  paymentId: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  confirmedAt: Date | null;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;

  @Prop({ type: Date, default: null })
  cancelledAt: Date | null;

  @Prop({ type: Date, default: null })
  expiredAt: Date | null;

  @Prop({ type: String, trim: true, default: null })
  cancellationReason: string | null;

  @Prop({
    type: String,
    enum: ['USER', 'HOTEL', 'SYSTEM', null],
    default: null,
  })
  cancelledBy: 'USER' | 'HOTEL' | 'SYSTEM' | null;

  @Prop({ type: Types.ObjectId, ref: 'Refund', default: null })
  refundId: Types.ObjectId | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const HotelBookingSchema = SchemaFactory.createForClass(HotelBooking);
HotelBookingSchema.index({ userId: 1, status: 1, checkInDate: -1 });
