import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { CabinClass } from '../../common/enums';

@Schema()
export class FlightCabin {
  _id: Types.ObjectId;

  @Prop({ type: String, enum: CabinClass, required: true, immutable: true })
  cabinClass: CabinClass;

  @Prop({ required: true, min: 1, validate: Number.isSafeInteger })
  seatCount: number;

  @Prop({ required: true, min: 0.01 })
  price: number;

  @Prop({ required: true, immutable: true })
  currency: string;

  @Prop({ required: true, min: 0, validate: Number.isSafeInteger })
  freeBaggageCount: number;

  @Prop({ required: true, min: 0 })
  maxBagWeightKg: number;

  @Prop({ required: true, min: 0, default: 0, validate: Number.isSafeInteger })
  bookedSeats: number;

  @Prop({ required: true, min: 0, default: 0, validate: Number.isSafeInteger })
  heldSeats: number;
}

export const FlightCabinSchema = SchemaFactory.createForClass(FlightCabin);
