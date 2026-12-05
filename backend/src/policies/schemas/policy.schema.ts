import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { ProviderType } from '../../common/enums';
import { APP_CONSTANTS } from '../../common/constants/app.constants';

export type ProviderPolicyDocument = ProviderPolicy & Document;

@Schema({ _id: false })
export class CancellationTier {
  @Prop({ type: Number, required: true, min: 0 })
  minDaysBefore: number;

  @Prop({ type: Number, required: true, min: 0, max: 100 })
  refundPercentage: number;

  @Prop({ type: String, trim: true, default: '' })
  description?: string;
}

export const CancellationTierSchema =
  SchemaFactory.createForClass(CancellationTier);

@Schema({ _id: false })
export class BaggagePolicy {
  @Prop({ type: Number, required: true, min: 0, default: 0 })
  extraBagFee: number;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  extraKgFee: number;

  @Prop({ type: Number, required: true, min: 0, default: 3 })
  maxExtraBags: number;

  @Prop({ type: Number, required: true, min: 0, default: 23 })
  maxExtraWeightKg: number;

  @Prop({
    type: String,
    uppercase: true,
    trim: true,
    default: () => APP_CONSTANTS.PLATFORM_CURRENCY,
  })
  currency: string;

  @Prop({ type: String, trim: true, default: '' })
  notes?: string;
}

export const BaggagePolicySchema = SchemaFactory.createForClass(BaggagePolicy);

@Schema({ timestamps: true })
export class ProviderPolicy {
  @Prop({ type: String, enum: ProviderType, required: true })
  providerType: ProviderType;

  @Prop({ type: Types.ObjectId, required: true })
  providerId: Types.ObjectId;

  // Airline extra-baggage rules (FLT-04, FLT-08)
  @Prop({ type: BaggagePolicySchema, default: null })
  baggagePolicy: BaggagePolicy | null;

  // Hotel check-in / check-out times in HH:mm format (HTL-09)
  @Prop({ type: String, trim: true, default: null })
  checkInTime: string | null;

  @Prop({ type: String, trim: true, default: null })
  checkOutTime: string | null;

  @Prop({ type: String, trim: true, default: '' })
  hotelNotes: string;

  // Shared cancellation tiers for airlines (FLT-09) and hotels (HTL-10)
  @Prop({ type: [CancellationTierSchema], default: [] })
  cancellationTiers: CancellationTier[];

  @Prop({ type: String, trim: true, default: '' })
  cancellationNotes: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedBy: Types.ObjectId | null;
}

export const ProviderPolicySchema =
  SchemaFactory.createForClass(ProviderPolicy);

// One policy document per (providerType, providerId)
ProviderPolicySchema.index(
  { providerType: 1, providerId: 1 },
  { unique: true },
);

//Defines the MongoDB ProviderPolicy collection.
// Each airline or hotel has at most one policy document
//  (enforced by a unique index on { providerType, providerId })
// storing airline extra-baggage rules, hotel check-in/check-out times,
// and tiered cancellation refund percentages.
