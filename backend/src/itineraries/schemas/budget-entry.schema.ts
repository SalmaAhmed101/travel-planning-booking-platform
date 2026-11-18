import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';
import { BudgetCategory } from '../../common/enums';

@Schema({ timestamps: true })
export class BudgetEntry {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Itinerary',
    required: true,
    index: true,
  })
  itineraryId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  dayId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(BudgetCategory), required: true })
  category: BudgetCategory;

  @Prop({ type: Number, required: true, min: 0 })
  amount: number;

  // 3-letter currency code, e.g. "EGP"
  @Prop({ type: String, required: true, uppercase: true, trim: true })
  currency: string;

  @Prop({ type: String, trim: true })
  description?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const BudgetEntrySchema = SchemaFactory.createForClass(BudgetEntry);
