import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AirlinesModule } from '../airlines/airlines.module';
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
    MongooseModule.forFeature([
      { name: Flight.name, schema: FlightSchema },
      { name: Airport.name, schema: AirportSchema },
    ]),
  ],
  controllers: [FlightsController, FlightCabinsController],
  providers: [FlightSearchService, FlightsService, FlightCabinsService],
  exports: [FlightSearchService],
})
export class FlightsModule {}
