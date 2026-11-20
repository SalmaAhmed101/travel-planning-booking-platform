import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export enum FlightHoldStatus {
  HELD = 'HELD',
  BOOKED = 'BOOKED',
  RELEASED = 'RELEASED',
}

@Schema({ _id: false })
class ExtraBags {
  @Prop({ type: Number, required: true })
  passengerNumber: number;

  @Prop({ type: [Number], required: true })
  bagWeightsKg: number[];
}

@Schema({ _id: false })
export class FlightHoldLeg {
  @Prop({ type: Types.ObjectId, ref: 'Flight', required: true })
  flightId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  cabinId: Types.ObjectId;

  @Prop({ type: [SchemaFactory.createForClass(ExtraBags)], default: [] })
  extraBaggage: ExtraBags[];
}

@Schema({ timestamps: true })
export class FlightHold {
  _id: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, required: true })
  idempotencyKey: string;

  @Prop({ type: String, required: true })
  requestDigest: string;

  @Prop({ type: [SchemaFactory.createForClass(FlightHoldLeg)], required: true })
  legs: FlightHoldLeg[];

  @Prop({ type: Number, required: true, min: 1 })
  seats: number;

  @Prop({ type: Date, required: true })
  expiresAt: Date;

  @Prop({ type: String, enum: FlightHoldStatus, required: true })
  status: FlightHoldStatus;
}

export const FlightHoldSchema = SchemaFactory.createForClass(FlightHold);
FlightHoldSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
