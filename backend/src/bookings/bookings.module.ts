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
import { Airline, AirlineSchema } from '../airlines/schemas/airline.schema';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import {
  Airport,
  AirportSchema,
} from '../reference-data/schemas/reference-data.schema';
import { Payment, PaymentSchema } from '../payments/schemas/payment.schema';
import { Refund, RefundSchema } from '../payments/schemas/refund.schema';
import { PoliciesModule } from '../policies/policies.module';
import { PaymentsModule } from '../payments/payments.module';
import { FlightHoldsModule } from '../flight-holds/flight-holds.module';
import { HotelHoldsModule } from '../hotel-holds/hotel-holds.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingsService } from './bookings.service';
import { FlightChangeService } from './flight-change.service';
import { FlightBookingsController } from './flight-bookings.controller';
import { FlightChangeController } from './flight-change.controller';
import { HotelBookingsLifecycleController } from './hotel-bookings.controller';
import { BookingPoliciesController } from './booking-policies.controller';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    MongooseModule.forFeature([
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
      { name: Flight.name, schema: FlightSchema },
      { name: Airline.name, schema: AirlineSchema },
      { name: Airport.name, schema: AirportSchema },
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
    ]),
    PoliciesModule,
    PaymentsModule,
    FlightHoldsModule,
    HotelHoldsModule,
    NotificationsModule,
  ],
  controllers: [
    FlightBookingsController,
    FlightChangeController,
    HotelBookingsLifecycleController,
    BookingPoliciesController,
  ],
  providers: [BookingsService, FlightChangeService],
  exports: [BookingsService, MongooseModule],
})
export class BookingsModule {}
