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

  // Gives seat reservations a write conflict with provider status changes.
  @Prop({ type: Number, select: false })
  reservationRevision?: number;
}

export const AirlineSchema = SchemaFactory.createForClass(Airline);
