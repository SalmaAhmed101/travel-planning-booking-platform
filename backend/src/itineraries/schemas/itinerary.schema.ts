import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { Visibility } from '../../common/enums';

// One day inside an itinerary. Mongoose gives every day its own _id automatically.
// NOTE: we do NOT store day number or date. They are derived from the day's
// position in the array + the itinerary startDate (see itinerary.mapper.ts).
@Schema()
export class ItineraryDay {
  _id?: Types.ObjectId;

  // City natural key from the reference data, e.g. "cairo"
  @Prop({ type: String, required: true, trim: true })
  city: string;

  @Prop({ type: String, trim: true })
  title?: string;
}
export const ItineraryDaySchema = SchemaFactory.createForClass(ItineraryDay);

// Attribution info, filled in when a public itinerary is cloned (ITN-21)
@Schema({ _id: false })
export class ClonedFrom {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  itineraryId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  ownerId: Types.ObjectId;

  @Prop({ type: String })
  ownerName?: string;

  @Prop({ type: String, required: true })
  title: string;
}
export const ClonedFromSchema = SchemaFactory.createForClass(ClonedFrom);

// `timestamps: true` makes Mongoose maintain createdAt / updatedAt for us
@Schema({ timestamps: true })
export class Itinerary {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  ownerId: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  title: string;

  // ISO country codes such as "EG"
  @Prop({ type: [String], default: [] })
  countries: string[];

  // "YYYY-MM-DD" (date-only string, see terminology)
  @Prop({ type: String, required: true })
  startDate: string;

  @Prop({
    type: String,
    enum: Object.values(Visibility),
    default: Visibility.PRIVATE,
    index: true,
  })
  visibility: Visibility;

  // Set by an admin through Member 7's moderation. Hidden items never show publicly.
  @Prop({ type: Boolean, default: false, index: true })
  isHidden: boolean;

  // The ORDER of this array is the day order. dayNumber = position + 1.
  @Prop({ type: [ItineraryDaySchema], default: [] })
  days: ItineraryDay[];

  @Prop({ type: ClonedFromSchema, default: null })
  clonedFrom?: ClonedFrom | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export type ItineraryDocument = HydratedDocument<Itinerary>;
export const ItinerarySchema = SchemaFactory.createForClass(Itinerary);
