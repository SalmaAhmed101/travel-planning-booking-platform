import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Payment, PaymentSchema } from './schemas/payment.schema';
import { Refund, RefundSchema } from './schemas/refund.schema';
import {
  FlightBooking,
  FlightBookingSchema,
} from '../bookings/schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../bookings/schemas/hotel-booking.schema';
import { FlightHoldsModule } from '../flight-holds/flight-holds.module';
import { HotelHoldsModule } from '../hotel-holds/hotel-holds.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StripeService } from './stripe.service';
import { RefundsService } from './refunds.service';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { RefundsController } from './refunds.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
    FlightHoldsModule,
    HotelHoldsModule,
    NotificationsModule,
  ],
  controllers: [PaymentsController, RefundsController],
  providers: [StripeService, RefundsService, PaymentsService],
  exports: [StripeService, RefundsService, PaymentsService],
})
export class PaymentsModule {}
