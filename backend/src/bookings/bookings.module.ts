import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  FlightBooking,
  FlightBookingSchema,
} from './schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from './schemas/hotel-booking.schema';
import { PoliciesModule } from '../policies/policies.module';
import { PaymentsModule } from '../payments/payments.module';
import { FlightHoldsModule } from '../flight-holds/flight-holds.module';
import { HotelHoldsModule } from '../hotel-holds/hotel-holds.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingsService } from './bookings.service';
import { FlightBookingsController } from './flight-bookings.controller';
import { HotelBookingsLifecycleController } from './hotel-bookings.controller';
import { BookingPoliciesController } from './booking-policies.controller';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    MongooseModule.forFeature([
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
    PoliciesModule,
    PaymentsModule,
    FlightHoldsModule,
    HotelHoldsModule,
    NotificationsModule,
  ],
  controllers: [
    FlightBookingsController,
    HotelBookingsLifecycleController,
    BookingPoliciesController,
  ],
  providers: [BookingsService],
  exports: [BookingsService, MongooseModule],
})
export class BookingsModule {}
