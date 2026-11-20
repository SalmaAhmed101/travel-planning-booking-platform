import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AirlinesModule } from '../airlines/airlines.module';
import { Airline, AirlineSchema } from '../airlines/schemas/airline.schema';
import {
  FlightBooking,
  FlightBookingSchema,
} from '../bookings/schemas/flight-booking.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { PoliciesModule } from '../policies/policies.module';
import {
  Airport,
  AirportSchema,
} from '../reference-data/schemas/reference-data.schema';
import { FlightCabinsController } from './flight-cabins.controller';
import { FlightBookingListController } from './flight-booking-list.controller';
import { FlightBookingListService } from './flight-booking-list.service';
import { FlightCabinsService } from './flight-cabins.service';
import { FlightDetailsService } from './flight-details.service';
import { FlightPassengerDetailsController } from './flight-passenger-details.controller';
import { FlightPassengerDetailsService } from './flight-passenger-details.service';
import { FlightSearchController } from './flight-search.controller';
import { FlightSearchService } from './flight-search.service';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';
import { Flight, FlightSchema } from './schemas/flight.schema';

@Module({
  imports: [
    AirlinesModule,
    NotificationsModule,
    PoliciesModule,
    MongooseModule.forFeature([
      { name: Flight.name, schema: FlightSchema },
      { name: Airport.name, schema: AirportSchema },
      { name: Airline.name, schema: AirlineSchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
    ]),
  ],
  controllers: [
    FlightsController,
    FlightCabinsController,
    FlightSearchController,
    FlightPassengerDetailsController,
    FlightBookingListController,
  ],
  providers: [
    FlightSearchService,
    FlightDetailsService,
    FlightPassengerDetailsService,
    FlightsService,
    FlightCabinsService,
    FlightBookingListService,
  ],
  exports: [FlightSearchService, FlightPassengerDetailsService],
})
export class FlightsModule {}
