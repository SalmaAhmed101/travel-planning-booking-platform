import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { BookingType, RefundStatus } from '../../common/enums';
import { APP_CONSTANTS } from '../../common/constants/app.constants';

export type RefundDocument = Refund & Document;

// PAY-03: Refund record and status tracking
@Schema({ timestamps: true })
export class Refund {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  bookingId: Types.ObjectId;

  @Prop({ type: String, enum: BookingType, required: true })
  bookingType: BookingType;

  @Prop({ type: Types.ObjectId, ref: 'Payment', required: true })
  paymentId: Types.ObjectId;

  @Prop({ type: String, required: true })
  stripePaymentIntentId: string;

  @Prop({ type: String, sparse: true, unique: true })
  stripeRefundId?: string;

  @Prop({ type: Number, required: true, min: 0 })
  amount: number;

  @Prop({
    type: String,
    uppercase: true,
    trim: true,
    required: true,
    default: () => APP_CONSTANTS.PLATFORM_CURRENCY,
  })
  currency: string;

  @Prop({ type: Number, required: true, min: 0, max: 100 })
  refundPercentage: number;

  @Prop({
    type: String,
    enum: RefundStatus,
    default: RefundStatus.PENDING,
    index: true,
  })
  status: RefundStatus;

  @Prop({ type: String, trim: true, default: '' })
  reason: string;

  @Prop({ type: String, trim: true, default: null })
  failureReason: string | null;

  @Prop({ type: Date, default: null })
  processedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RefundSchema = SchemaFactory.createForClass(Refund);
