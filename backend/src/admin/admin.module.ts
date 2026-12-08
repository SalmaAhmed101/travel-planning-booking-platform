import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module';
import { AuditModule } from '../audit/audit.module';
import { HotelsModule } from '../hotels/hotels.module';
import { AirlinesModule } from '../airlines/airlines.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';
import { Airline, AirlineSchema } from '../airlines/schemas/airline.schema';

@Module({
  imports: [
    // read-only lists of hotels and airlines for GET /admin/providers (ACC-15)
    MongooseModule.forFeature([
      { name: Hotel.name, schema: HotelSchema },
      { name: Airline.name, schema: AirlineSchema },
    ]),
    UsersModule,
    AuditModule,
    HotelsModule,
    AirlinesModule,
    NotificationsModule,
    BookingsModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
