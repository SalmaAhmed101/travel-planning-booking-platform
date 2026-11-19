import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { BookingStatus, CabinClass, PassengerType } from '../../common/enums';
import { APP_CONSTANTS } from '../../common/constants/app.constants';

export type FlightBookingDocument = FlightBooking & Document;

@Schema({ _id: false })
export class BookingPassenger {
  @Prop({ type: String, required: true, trim: true })
  firstName: string;

  @Prop({ type: String, required: true, trim: true })
  lastName: string;

  @Prop({ type: String, enum: PassengerType, default: PassengerType.ADULT })
  type: PassengerType;

  @Prop({ type: String, trim: true, default: null })
  dateOfBirth: string | null;

  @Prop({ type: String, trim: true, default: null })
  passportNumber: string | null;

  @Prop({ type: Number, min: 0, default: 0 })
  extraBags: number;

  @Prop({ type: Number, min: 0, default: 0 })
  extraWeightKg: number;

  @Prop({ type: String, trim: true, default: null })
  seatNumber: string | null;
}

export const BookingPassengerSchema =
  SchemaFactory.createForClass(BookingPassenger);

@Schema({ timestamps: true })
export class FlightBooking {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Airline', required: true, index: true })
  airlineId: Types.ObjectId;

  @Prop({ type: String, trim: true, default: '' })
  airlineName: string;

  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true, index: true })
  flightId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Flight', default: null, index: true })
  returnFlightId: Types.ObjectId | null;

  // Hold ID tracked by M3 FlightInventoryService (falls back to _id if omitted)
  @Prop({ type: String, trim: true, default: null })
  holdId: string | null;

  // Unique confirmation reference generated after payment (FLT-23)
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

  @Prop({ type: String, enum: CabinClass, default: CabinClass.ECONOMY })
  cabinClass: CabinClass;

  @Prop({ type: String, enum: ['ONE_WAY', 'ROUND_TRIP'], default: 'ONE_WAY' })
  tripType: 'ONE_WAY' | 'ROUND_TRIP';

  // Flight snapshot fields for booking list & e-ticket PDF
  @Prop({ type: String, trim: true, default: '' })
  flightNumber: string;

  @Prop({ type: String, uppercase: true, trim: true, default: '' })
  departureAirport: string;

  @Prop({ type: String, uppercase: true, trim: true, default: '' })
  arrivalAirport: string;

  @Prop({ type: String, trim: true, default: 'UTC' })
  departureTimeZone: string;

  @Prop({ type: String, trim: true, default: 'UTC' })
  arrivalTimeZone: string;

  @Prop({ type: Date, required: true, index: true })
  departureTime: Date;

  @Prop({ type: Date, default: null })
  arrivalTime: Date | null;

  @Prop({ type: Date, default: null })
  returnDepartureTime: Date | null;

  @Prop({ type: Date, default: null })
  returnArrivalTime: Date | null;

  @Prop({ type: [BookingPassengerSchema], default: [] })
  passengers: BookingPassenger[];

  @Prop({ type: Number, min: 0, default: 0 })
  basePrice: number;

  @Prop({ type: Number, min: 0, default: 0 })
  baggageFee: number;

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
    enum: ['USER', 'AIRLINE', 'SYSTEM', null],
    default: null,
  })
  cancelledBy: 'USER' | 'AIRLINE' | 'SYSTEM' | null;

  @Prop({ type: Types.ObjectId, ref: 'Refund', default: null })
  refundId: Types.ObjectId | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);
FlightBookingSchema.index({ userId: 1, status: 1, departureTime: -1 });
