import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { BookingType } from '../../common/enums';
import { APP_CONSTANTS } from '../../common/constants/app.constants';

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  CANCELED = 'CANCELED',
}

export type PaymentDocument = Payment & Document;

// PAY-01: Stores only Stripe references and statuses — NEVER raw card data.
@Schema({ timestamps: true })
export class Payment {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  bookingId: Types.ObjectId;

  @Prop({ type: String, enum: BookingType, required: true })
  bookingType: BookingType;

  @Prop({ type: Number, required: true, min: 0 })
  amount: number;

  @Prop({ type: Number, required: true, min: 0 })
  amountInMinorUnits: number;

  @Prop({
    type: String,
    uppercase: true,
    trim: true,
    required: true,
    default: () => APP_CONSTANTS.PLATFORM_CURRENCY,
  })
  currency: string;

  @Prop({ type: String, required: true, unique: true })
  stripePaymentIntentId: string;

  @Prop({ type: String, default: null })
  stripeChargeId: string | null;

  @Prop({
    type: String,
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
    index: true,
  })
  status: PaymentStatus;

  @Prop({ type: Number, default: 1, min: 1 })
  attempts: number;

  @Prop({ type: String, default: null })
  failureReason: string | null;

  @Prop({ type: Date, default: null })
  paidAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ bookingId: 1, bookingType: 1 });
