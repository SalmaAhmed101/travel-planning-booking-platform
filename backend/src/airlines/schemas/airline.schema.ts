import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class Airline {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  code: string;

  @Prop({ type: String, default: null })
  logoFilename: string | null;

  @Prop({ required: true, default: true })
  isActive: boolean;
}

export const AirlineSchema = SchemaFactory.createForClass(Airline);
