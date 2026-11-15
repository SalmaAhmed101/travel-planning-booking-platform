import { Module } from '@nestjs/common';
import { FlightInventoryService } from './flight-inventory.service';

@Module({
  providers: [FlightInventoryService],
  exports: [FlightInventoryService],
})
export class FlightHoldsModule {}

