import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExchangeRatesService } from './exchange-rates.service';
import {
  ExchangeRateSnapshot,
  ExchangeRateSnapshotSchema,
} from './schemas/exchange-rate-snapshot.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExchangeRateSnapshot.name, schema: ExchangeRateSnapshotSchema },
    ]),
  ],
  providers: [ExchangeRatesService],
  exports: [ExchangeRatesService],
})
export class ExchangeRatesModule {}
