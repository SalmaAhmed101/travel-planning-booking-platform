import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Hotel extends Document {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  address: string;

  // natural keys from reference-data (City.city_id, Country.code)
  @Prop({ required: true, lowercase: true, trim: true })
  city_id: string;

  @Prop({ required: true, uppercase: true, trim: true })
  country_code: string;

  @Prop({ default: '' })
  description: string;

  // image URLs from UploadService, max 5 (GEN-08)
  @Prop({
    type: [String],
    default: [],
    validate: [(v: string[]) => v.length <= 5, 'A hotel can have at most 5 photos'],
  })
  photos: string[];

  @Prop({ required: true, min: 1, max: 5 })
  starClass: number;

  @Prop({ type: [String], default: [] })
  amenities: string[];

  // false = hidden from search, cannot be held/booked (ACC-15)
  @Prop({ default: true })
  isActive: boolean;

  // maintained by M7 through HotelsService.updateRating
  @Prop({ default: 0, min: 0, max: 5 })
  averageRating: number;

  @Prop({ default: 0, min: 0 })
  ratingCount: number;
}

export const HotelSchema = SchemaFactory.createForClass(Hotel);
HotelSchema.index({ city_id: 1, isActive: 1 });
HotelSchema.index({ country_code: 1, isActive: 1 });