import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Airline, AirlineSchema } from '../airlines/schemas/airline.schema';
import {
  FlightBooking,
  FlightBookingSchema,
} from '../bookings/schemas/flight-booking.schema';
import { FlightsModule } from '../flights/flights.module';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import { FlightHold, FlightHoldSchema } from './flight-hold.schema';
import { FlightHoldsController } from './flight-holds.controller';
import { FlightHoldsService } from './flight-holds.service';
import { FlightInventoryService } from './flight-inventory.service';
import { FlightSeatSelectionController } from './flight-seat-selection.controller';
import { FlightSeatSelectionService } from './flight-seat-selection.service';

@Module({
  imports: [
    FlightsModule,
    MongooseModule.forFeature([
      { name: FlightHold.name, schema: FlightHoldSchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: Flight.name, schema: FlightSchema },
      { name: Airline.name, schema: AirlineSchema },
    ]),
  ],
  controllers: [FlightHoldsController, FlightSeatSelectionController],
  providers: [
    FlightHoldsService,
    FlightInventoryService,
    FlightSeatSelectionService,
  ],
  exports: [FlightInventoryService],
})
export class FlightHoldsModule {}
