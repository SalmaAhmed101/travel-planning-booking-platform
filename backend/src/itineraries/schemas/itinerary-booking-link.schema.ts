import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';
import { BookingType } from '../../common/enums';

// ITN-27 (bonus): "this booking belongs to this day of this itinerary".
// The booking itself stays in Member 5's collections; we only keep a link + small snapshot.
@Schema({ timestamps: true, collection: 'itinerary_booking_links' })
export class ItineraryBookingLink {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Itinerary',
    required: true,
    index: true,
  })
  itineraryId: Types.ObjectId;

  // Which embedded day of the itinerary
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  dayId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  ownerId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(BookingType), required: true })
  bookingType: BookingType;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  bookingId: Types.ObjectId;

  // Snapshot taken when the booking was attached
  @Prop({ type: String })
  status?: string;

  @Prop({ type: String })
  reference?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ItineraryBookingLinkSchema =
  SchemaFactory.createForClass(ItineraryBookingLink);

// The same booking cannot be attached twice to the same itinerary (even under concurrent requests)
ItineraryBookingLinkSchema.index(
  { itineraryId: 1, bookingType: 1, bookingId: 1 },
  { unique: true },
);
