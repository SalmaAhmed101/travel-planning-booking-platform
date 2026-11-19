import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UploadsModule } from '../uploads/uploads.module';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { ItinerariesController } from './itineraries.controller';
import { ItinerariesService } from './itineraries.service';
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

@Module({
  imports: [
    UploadsModule, // M1: validateImage for activity images
    ExchangeRatesModule, // exchange rates for the budget summary
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: BudgetEntry.name, schema: BudgetEntrySchema },
      { name: TransportCost.name, schema: TransportCostSchema },
    ]),
  ],
  controllers: [
    ItinerariesController,
    ActivitiesController,
    BudgetsController,
    BudgetSummaryController,
    TransportCostsController,
  ],
  providers: [
    ItinerariesService,
    ActivitiesService,
    BudgetsService,
    BudgetSummaryService,
    TransportCostsService,
  ],
  exports: [ItinerariesService], // Member 7 uses getPublic / getOwned / setHidden / remove
})
export class ItinerariesModule {}
