import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import axios from 'axios';
import { Model } from 'mongoose';
import { ExchangeRateSnapshot } from './schemas/exchange-rate-snapshot.schema';

// All rates are measured against USD, so ONE API call covers every currency pair
export const RATES_BASE = 'USD';

const DEFAULT_TTL_MINUTES = 24 * 60; // "daily cache"
const RETRY_COOLDOWN_MS = 60 * 1000; // after a failure, wait 1 minute before trying the API again
const REQUEST_TIMEOUT_MS = 8000;

export interface RatesResult {
  base: string;
  rates: Record<string, number>;
  fetchedAt: Date;
  // true = the API could not be reached and these are the last saved rates
  isStale: boolean;
}

interface SnapshotLean {
  base: string;
  rates: Record<string, number>;
  fetchedAt: Date;
}

// Money is shown with 2 decimals
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger(ExchangeRatesService.name);

  // If two requests need fresh rates at the same moment, they share one API call
  private inflight: Promise<RatesResult> | null = null;
  private lastFailureAt = 0;

  constructor(
    @InjectModel(ExchangeRateSnapshot.name)
    private readonly snapshotModel: Model<ExchangeRateSnapshot>,
    private readonly config: ConfigService,
  ) {}

  // ───────────── public API ─────────────

  async getRates(): Promise<RatesResult> {
    if (this.inflight) return this.inflight;
    this.inflight = this.loadRates().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  // true if the provider has a rate for this currency code
  isSupported(code: string, rates: Record<string, number>): boolean {
    return typeof rates[code] === 'number' && rates[code] > 0;
  }

  // Converts via USD: amount / rate(from) * rate(to). Returns null if a currency has no rate.
  convert(
    amount: number,
    from: string,
    to: string,
    rates: Record<string, number>,
  ): number | null {
    if (from === to) return amount;
    const rateFrom = rates[from];
    const rateTo = rates[to];
    if (!rateFrom || !rateTo) return null;
    return (amount / rateFrom) * rateTo;
  }

  // ───────────── cache + fallback logic ─────────────

  private async loadRates(): Promise<RatesResult> {
    const snapshot = (await this.snapshotModel
      .findOne({ base: RATES_BASE })
      .lean()) as unknown as SnapshotLean | null;

    const now = Date.now();

    // 1. Fresh enough? Use the saved copy, no API call.
    if (
      snapshot &&
      now - new Date(snapshot.fetchedAt).getTime() < this.cacheTtlMs
    ) {
      return this.toResult(snapshot, false);
    }

    // 2. Old or missing: ask the API. (If it failed a moment ago and we have a
    //    saved copy, skip the API for a minute so requests stay fast.)
    const inCooldown = now - this.lastFailureAt < RETRY_COOLDOWN_MS;
    if (!(snapshot && inCooldown)) {
      try {
        const fresh = await this.fetchFromApi();
        await this.save(fresh.rates, fresh.providerTimestamp);
        return {
          base: RATES_BASE,
          rates: fresh.rates,
          fetchedAt: new Date(),
          isStale: false,
        };
      } catch (err) {
        this.lastFailureAt = Date.now();
        this.logger.warn(
          `FXRatesAPI request failed: ${this.describeError(err)}`,
        );
      }
    }

    // 3. Fallback: the last saved rates, marked stale
    if (snapshot) {
      return this.toResult(snapshot, true);
    }

    throw new ServiceUnavailableException(
      'Exchange rates are currently unavailable. Please try again later.',
    );
  }

  private async fetchFromApi(): Promise<{
    rates: Record<string, number>;
    providerTimestamp?: Date;
  }> {
    const apiKey = this.config.get<string>('FX_API_KEY');
    const baseUrl = (
      this.config.get<string>('FX_API_BASE_URL') || 'https://api.fxratesapi.com'
    ).replace(/\/+$/, '');

    if (!apiKey) {
      throw new Error('FX_API_KEY is not configured');
    }

    // The key is sent from the server only. It is never logged or returned to the frontend.
    const response = await axios.get(`${baseUrl}/latest`, {
      params: { base: RATES_BASE, api_key: apiKey },
      timeout: REQUEST_TIMEOUT_MS,
    });

    const data = response.data;
    if (
      !data ||
      data.success === false ||
      typeof data.rates !== 'object' ||
      data.rates === null
    ) {
      throw new Error('Unexpected response from the exchange-rate provider');
    }

    // Keep only well-formed entries: 3-letter code, positive number
    const rates: Record<string, number> = {};
    for (const [code, value] of Object.entries(data.rates)) {
      const key = code.toUpperCase();
      const num = Number(value);
      if (/^[A-Z]{3}$/.test(key) && Number.isFinite(num) && num > 0) {
        rates[key] = num;
      }
    }
    rates[RATES_BASE] = 1;
    if (Object.keys(rates).length < 2) {
      throw new Error('Exchange-rate provider returned no usable rates');
    }

    const ts = Number(data.timestamp);
    return {
      rates,
      providerTimestamp:
        Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000) : undefined,
    };
  }

  private async save(
    rates: Record<string, number>,
    providerTimestamp?: Date,
  ): Promise<void> {
    const set: Record<string, unknown> = { rates, fetchedAt: new Date() };
    if (providerTimestamp) set.providerTimestamp = providerTimestamp;

    try {
      // Upsert = update the one USD record, or create it the first time
      await this.snapshotModel.updateOne(
        { base: RATES_BASE },
        { $set: set },
        { upsert: true },
      );
    } catch (err) {
      // e.g. two servers created it at the same instant: harmless, the rates are still usable
      this.logger.warn(
        `Could not save exchange rates: ${this.describeError(err)}`,
      );
    }
  }

  // ───────────── helpers ─────────────

  // Optional local setting used only to test the fallback (0 = always treat rates as old)
  private get cacheTtlMs(): number {
    const raw = this.config.get<string>('FX_CACHE_TTL_MINUTES');
    if (raw === undefined || raw.trim() === '')
      return DEFAULT_TTL_MINUTES * 60 * 1000;
    const minutes = Number(raw);
    return Number.isFinite(minutes) && minutes >= 0
      ? minutes * 60 * 1000
      : DEFAULT_TTL_MINUTES * 60 * 1000;
  }

  private toResult(snapshot: SnapshotLean, isStale: boolean): RatesResult {
    return {
      base: snapshot.base,
      rates: snapshot.rates,
      fetchedAt: new Date(snapshot.fetchedAt),
      isStale,
    };
  }

  // Never print the full request (it contains the API key): only code, status and message
  private describeError(err: unknown): string {
    if (axios.isAxiosError(err)) {
      const status = err.response ? ` HTTP ${err.response.status}` : '';
      return `${err.code ?? 'ERROR'}${status}: ${err.message}`;
    }
    return err instanceof Error ? err.message : String(err);
  }
}
