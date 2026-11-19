import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

// One saved copy of the latest exchange-rate table (the "cache").
@Schema({ timestamps: true, collection: 'exchange_rate_snapshots' })
export class ExchangeRateSnapshot {
  // Rates are measured against this currency (always "USD")
  @Prop({ type: String, required: true, unique: true, uppercase: true })
  base: string;

  // { EGP: 48.5, EUR: 0.92, USD: 1, ... } = how many units of each currency equal 1 base unit
  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  rates: Record<string, number>;

  // When WE downloaded it (used to decide if it is older than 24 hours)
  @Prop({ type: Date, required: true })
  fetchedAt: Date;

  // The time the provider says the rates are from (informational)
  @Prop({ type: Date })
  providerTimestamp?: Date;
}

export type ExchangeRateSnapshotDocument =
  HydratedDocument<ExchangeRateSnapshot>;
export const ExchangeRateSnapshotSchema =
  SchemaFactory.createForClass(ExchangeRateSnapshot);
