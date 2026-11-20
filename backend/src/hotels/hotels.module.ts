import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Hotel, HotelSchema } from './schemas/hotel.schema';
import { Room, RoomSchema } from '../rooms/schemas/room.schema';
import { RoomNight, RoomNightSchema } from '../hotel-holds/schemas/room-night.schema';
import {
  City,
  CitySchema,
  Country,
  CountrySchema,
} from '../reference-data/schemas/reference-data.schema';
import { HotelsController } from './hotels.controller';
import { HotelSearchController } from './hotel-search.controller';
import { HotelsService } from './hotels.service';
import { HotelSearchService } from './hotel-search.service';
import { HotelReservationsController } from './hotel-reservations.controller';
import { HotelReservationsService } from './hotel-reservations.service';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../bookings/schemas/hotel-booking.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Hotel.name, schema: HotelSchema },
      { name: Room.name, schema: RoomSchema },
      { name: RoomNight.name, schema: RoomNightSchema },
      { name: City.name, schema: CitySchema },
      { name: Country.name, schema: CountrySchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
  ],
  // HotelSearchController must come first so GET /hotels/search is matched
  // before GET /hotels/:id
  controllers: [HotelSearchController, HotelsController, HotelReservationsController],
  providers: [HotelsService, HotelSearchService, HotelReservationsService],
  exports: [HotelsService, HotelSearchService],
})
export class HotelsModule {}