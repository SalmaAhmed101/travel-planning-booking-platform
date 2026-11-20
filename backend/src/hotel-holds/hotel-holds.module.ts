import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';
import { Room, RoomSchema } from '../rooms/schemas/room.schema';
import { RoomNight, RoomNightSchema } from './schemas/room-night.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../bookings/schemas/hotel-booking.schema';
import { HotelBookingsController } from './hotel-bookings.controller';
import { HotelHoldsService } from './hotel-holds.service';
import { HotelInventoryService } from './hotel-inventory.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Hotel.name, schema: HotelSchema },
      { name: Room.name, schema: RoomSchema },
      { name: RoomNight.name, schema: RoomNightSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
  ],
  controllers: [HotelBookingsController],
  providers: [HotelInventoryService, HotelHoldsService],
  // M5 imports HotelInventoryService (commitHold / release)
  exports: [HotelInventoryService, HotelHoldsService],
})
export class HotelHoldsModule {}