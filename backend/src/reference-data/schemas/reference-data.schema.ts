import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Country extends Document {
  @Prop({ required: true, unique: true })
  code: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  currency: string;
}
export const CountrySchema = SchemaFactory.createForClass(Country);

@Schema({ timestamps: true })
export class City extends Document {
  @Prop({ required: true, unique: true })
  city_id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  country_code: string;
}
export const CitySchema = SchemaFactory.createForClass(City);

@Schema({ timestamps: true })
export class Airport extends Document {
  @Prop({ required: true, unique: true })
  iata_code: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  city_id: string;

  @Prop({ required: true })
  country_code: string;

  @Prop({ required: true })
  time_zone: string;
}
export const AirportSchema = SchemaFactory.createForClass(Airport);

@Schema({ timestamps: true })
export class Attraction extends Document {
  @Prop({ required: true, unique: true })
  attraction_id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  city_id: string;
}
export const AttractionSchema = SchemaFactory.createForClass(Attraction);