import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Airline } from '../../airlines/schemas/airline.schema';
import { FlightStatus } from '../../common/enums';
import { Airport } from '../../reference-data/schemas/reference-data.schema';
import { FlightCabin, FlightCabinSchema } from './flight-cabin.schema';

@Schema({ _id: false })
class FlightSeatAssignment {
  @Prop({ type: Types.ObjectId, required: true })
  holdId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, required: true })
  cabinId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  passengerNumber: number;

  @Prop({ type: Number, required: true, min: 1 })
  slot: number;
}

@Schema({ timestamps: true })
export class Flight {
  @Prop({ required: true, trim: true, uppercase: true })
  flightNumber: string;

  @Prop({ type: Types.ObjectId, ref: Airline.name, required: true })
  airlineId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: Airport.name, required: true })
  departureAirportId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: Airport.name, required: true })
  arrivalAirportId: Types.ObjectId;

  @Prop({ type: Date, required: true })
  departureTime: Date;

  @Prop({ type: Date, required: true })
  arrivalTime: Date;

  @Prop({ required: true })
  departureLocalDate: string;

  @Prop({
    type: String,
    enum: FlightStatus,
    default: FlightStatus.SCHEDULED,
    required: true,
  })
  status: FlightStatus;

  @Prop({ type: [FlightCabinSchema], default: [] })
  cabins: FlightCabin[];

  @Prop({
    type: [SchemaFactory.createForClass(FlightSeatAssignment)],
    select: false,
  })
  seatAssignments?: FlightSeatAssignment[];

  // A flight's airports remain fixed after its first booking, even after release.
  @Prop({ type: Boolean, select: false })
  hasBooking?: boolean;
}

export const FlightSchema = SchemaFactory.createForClass(Flight);

FlightSchema.index(
  { airlineId: 1, flightNumber: 1, departureLocalDate: 1 },
  { unique: true },
);

FlightSchema.index({
  departureAirportId: 1,
  arrivalAirportId: 1,
  departureLocalDate: 1,
  status: 1,
  departureTime: 1,
});
