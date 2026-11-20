import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AirlinesModule } from '../airlines/airlines.module';
import {
  FlightBooking,
  FlightBookingSchema,
} from '../bookings/schemas/flight-booking.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  Airport,
  AirportSchema,
} from '../reference-data/schemas/reference-data.schema';
import { FlightSearchService } from './flight-search.service';
import { FlightCabinsController } from './flight-cabins.controller';
import { FlightCabinsService } from './flight-cabins.service';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';
import { Flight, FlightSchema } from './schemas/flight.schema';

@Module({
  imports: [
    AirlinesModule,
    NotificationsModule,
    MongooseModule.forFeature([
      { name: Flight.name, schema: FlightSchema },
      { name: Airport.name, schema: AirportSchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
    ]),
  ],
  controllers: [FlightsController, FlightCabinsController],
  providers: [FlightSearchService, FlightsService, FlightCabinsService],
  exports: [FlightSearchService],
})
export class FlightsModule {}
