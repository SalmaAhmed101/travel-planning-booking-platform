import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UploadsModule } from '../uploads/uploads.module';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { HotelsModule } from '../hotels/hotels.module';
import { FlightsModule } from '../flights/flights.module';
import { ItinerariesController } from './itineraries.controller';
import { ItinerariesService } from './itineraries.service';
import { PublicItinerariesController } from './public-itineraries.controller';
import { PublicItinerariesService } from './public-itineraries.service';
import { ItineraryLookupsController } from './itinerary-lookups.controller';
import { ItineraryLookupsService } from './itinerary-lookups.service';
import { ItineraryBookingsController } from './itinerary-bookings.controller';
import { ItineraryBookingsService } from './itinerary-bookings.service';
import { BookingLookupService } from './booking-lookup.service';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { BudgetSummaryController } from './budget-summary.controller';
import { BudgetSummaryService } from './budget-summary.service';
import { TransportCostsController } from './transport-costs.controller';
import { TransportCostsService } from './transport-costs.service';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { Activity, ActivitySchema } from './schemas/activity.schema';
import { BudgetEntry, BudgetEntrySchema } from './schemas/budget-entry.schema';
import {
  TransportCost,
  TransportCostSchema,
} from './schemas/transport-cost.schema';
import {
  ItineraryBookingLink,
  ItineraryBookingLinkSchema,
} from './schemas/itinerary-booking-link.schema';

@Module({
  imports: [
    UploadsModule, // M1: validateImage for activity images
    ExchangeRatesModule, // exchange rates for the budget summary
    HotelsModule, // M4: HotelSearchService (ITN-25)
    FlightsModule, // M3: FlightSearchService (ITN-26)
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: BudgetEntry.name, schema: BudgetEntrySchema },
      { name: TransportCost.name, schema: TransportCostSchema },
      { name: ItineraryBookingLink.name, schema: ItineraryBookingLinkSchema },
    ]),
  ],
  controllers: [
    PublicItinerariesController, // public/search and public/:id before the :id routes
    ItinerariesController,
    ItineraryLookupsController,
    ItineraryBookingsController,
    ActivitiesController,
    BudgetsController,
    BudgetSummaryController,
    TransportCostsController,
  ],
  providers: [
    ItinerariesService,
    PublicItinerariesService,
    ItineraryLookupsService,
    ItineraryBookingsService,
    BookingLookupService,
    ActivitiesService,
    BudgetsService,
    BudgetSummaryService,
    TransportCostsService,
  ],
  exports: [ItinerariesService], // Member 7 uses getPublic / getOwned / setHidden / remove
})
export class ItinerariesModule {}
