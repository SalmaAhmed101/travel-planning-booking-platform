import { Module } from '@nestjs/common';
import { ItinerariesService } from './itineraries.service';

@Module({
  providers: [ItinerariesService],
  exports: [ItinerariesService],
})
export class ItinerariesModule {}

