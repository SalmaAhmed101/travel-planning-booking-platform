import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class TransportCost {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Itinerary',
    required: true,
    index: true,
  })
  itineraryId: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  fromCity: string;

  @Prop({ type: String, required: true, trim: true })
  toCity: string;

  // Free text such as "flight", "train", "bus"
  @Prop({ type: String, trim: true })
  mode?: string;

  @Prop({ type: Number, required: true, min: 0 })
  amount: number;

  @Prop({ type: String, required: true, uppercase: true, trim: true })
  currency: string;

  @Prop({ type: String, trim: true })
  description?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const TransportCostSchema = SchemaFactory.createForClass(TransportCost);
