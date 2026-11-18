import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema()
export class ActivityImage {
  _id?: Types.ObjectId;

  // Public URL of the uploaded file
  @Prop({ type: String, required: true })
  url: string;

  // File name on disk, needed later to delete the file
  @Prop({ type: String })
  filename?: string;
}
export const ActivityImageSchema = SchemaFactory.createForClass(ActivityImage);

@Schema({ timestamps: true })
export class Activity {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Itinerary',
    required: true,
    index: true,
  })
  itineraryId: Types.ObjectId;

  // Which embedded day of the itinerary this belongs to
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  dayId: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  title: string;

  @Prop({ type: String, trim: true })
  description?: string;

  // "HH:mm" 24-hour strings, e.g. "09:30"
  @Prop({ type: String })
  startTime?: string;

  @Prop({ type: String })
  endTime?: string;

  @Prop({ type: String, trim: true })
  location?: string;

  // Position of the activity inside its day
  @Prop({ type: Number, default: 0 })
  order: number;

  @Prop({ type: [ActivityImageSchema], default: [] })
  images: ActivityImage[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
