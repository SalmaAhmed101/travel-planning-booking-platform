import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AirlinesModule } from '../airlines/airlines.module';
import {
  Airport,
  AirportSchema,
} from '../reference-data/schemas/reference-data.schema';
import { FlightSearchService } from './flight-search.service';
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
  controllers: [FlightsController],
  providers: [FlightSearchService, FlightsService],
  exports: [FlightSearchService],
})
export class FlightsModule {}
