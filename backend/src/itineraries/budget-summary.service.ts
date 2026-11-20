import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { APP_CONSTANTS } from '../common/constants/app.constants';
import { BudgetCategory } from '../common/enums';
import {
  ExchangeRatesService,
  RatesResult,
  roundMoney,
} from '../exchange-rates/exchange-rates.service';
import { ItinerariesService } from './itineraries.service';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost } from './schemas/transport-cost.schema';
import {
  BudgetLean,
  ItineraryLean,
  TransportCostLean,
  buildCityGroups,
  buildDays,
} from './itinerary.mapper';

type CategoryTotals = Record<BudgetCategory, number>;

function emptyCategories(): CategoryTotals {
  const totals = {} as CategoryTotals;
  for (const category of Object.values(BudgetCategory)) totals[category] = 0;
  return totals;
}

function roundCategories(totals: CategoryTotals): CategoryTotals {
  const out = {} as CategoryTotals;
  for (const category of Object.values(BudgetCategory))
    out[category] = roundMoney(totals[category]);
  return out;
}

function sumCategories(totals: CategoryTotals): number {
  return Object.values(BudgetCategory).reduce((sum, c) => sum + totals[c], 0);
}

export interface UnconvertibleItem {
  kind: 'BUDGET_ENTRY' | 'TRANSPORT_COST';
  id: string;
  currency: string;
  amount: number;
}

@Injectable()
export class BudgetSummaryService {
  constructor(
    @InjectModel(BudgetEntry.name)
    private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name)
    private readonly transportModel: Model<TransportCost>,
    private readonly itinerariesService: ItinerariesService,
    private readonly exchangeRates: ExchangeRatesService,
  ) {}

  async getSummary(
    itineraryId: Types.ObjectId,
    userId: string,
    defaultCurrency: string | undefined,
    requestedCurrency?: string,
  ) {
    // 1. Ownership (404 if it is not yours)
    const it = (await this.itinerariesService.getOwned(
      String(itineraryId),
      userId,
    )) as ItineraryLean;

    // 2. Which currency to show the totals in
    const display = (
      requestedCurrency ??
      defaultCurrency ??
      APP_CONSTANTS.PLATFORM_CURRENCY
    ).toUpperCase();
    if (!/^[A-Z]{3}$/.test(display)) {
      throw new BadRequestException(
        'currency must be a 3-letter code like USD',
      );
    }

    // 3. Load the money records
    const [entryDocs, transportDocs] = await Promise.all([
      this.budgetModel.find({ itineraryId: it._id }).lean(),
      this.transportModel
        .find({ itineraryId: it._id })
        .sort({ createdAt: 1, _id: 1 })
        .lean(),
    ]);
    const entries = entryDocs as unknown as BudgetLean[];
    const transports = transportDocs as unknown as TransportCostLean[];

    // 4. Rates. If they are unavailable, we can still answer when nothing needs converting.
    const needsConversion = [...entries, ...transports].some(
      (x) => x.currency !== display,
    );
    let rates: RatesResult | null = null;
    try {
      rates = await this.exchangeRates.getRates();
    } catch (err) {
      if (needsConversion) throw err; // 503 from ExchangeRatesService
    }

    if (rates && !this.exchangeRates.isSupported(display, rates.rates)) {
      throw new BadRequestException(
        `Currency ${display} is not supported by the exchange-rate provider`,
      );
    }

    // Converts one amount into the display currency (null = no rate for that currency).
    // Also remembers the multiplier used, so the response can show it.
    const usedRates: Record<string, number> = {};
    const toDisplay = (amount: number, currency: string): number | null => {
      if (currency === display) {
        usedRates[currency] = 1;
        return amount;
      }
      if (!rates) return null;
      const converted = this.exchangeRates.convert(
        amount,
        currency,
        display,
        rates.rates,
      );
      if (converted !== null) {
        const multiplier = this.exchangeRates.convert(
          1,
          currency,
          display,
          rates.rates,
        );
        if (multiplier !== null)
          usedRates[currency] = Number(multiplier.toPrecision(6));
      }
      return converted;
    };

    // 5. Daily budget entries, grouped by day
    const days = buildDays(it);
    const perDay = new Map(
      days.map((d) => [d.id, { total: 0, byCategory: emptyCategories() }]),
    );
    const unconvertible: UnconvertibleItem[] = [];

    for (const entry of entries) {
      const day = perDay.get(String(entry.dayId));
      if (!day) continue; // entry of a day that no longer exists

      const converted = toDisplay(entry.amount, entry.currency);
      if (converted === null) {
        unconvertible.push({
          kind: 'BUDGET_ENTRY',
          id: String(entry._id),
          currency: entry.currency,
          amount: entry.amount,
        });
        continue;
      }
      day.byCategory[entry.category] += converted;
      day.total += converted;
    }

    // 6. Totals per category, per day and per city group (ITN-09 subtotals)
    const overall = emptyCategories();
    for (const day of perDay.values()) {
      for (const category of Object.values(BudgetCategory)) {
        overall[category] += day.byCategory[category];
      }
    }

    const dayRows = days.map((d) => {
      const day = perDay.get(d.id)!;
      return {
        dayId: d.id,
        dayNumber: d.dayNumber,
        date: d.date,
        city: d.city,
        total: roundMoney(day.total),
        byCategory: roundCategories(day.byCategory),
      };
    });

    const cityGroups = buildCityGroups(days).map((group) => {
      const byCategory = emptyCategories();
      for (const dayId of group.dayIds) {
        const day = perDay.get(dayId)!;
        for (const category of Object.values(BudgetCategory)) {
          byCategory[category] += day.byCategory[category];
        }
      }
      return {
        city: group.city,
        fromDay: group.fromDay,
        toDay: group.toDay,
        startDate: group.startDate,
        endDate: group.endDate,
        total: roundMoney(sumCategories(byCategory)),
        byCategory: roundCategories(byCategory),
      };
    });

    // 7. Intercity transport costs (kept separate from daily budgets)
    let transportTotal = 0;
    const transportRows = transports.map((t) => {
      const converted = toDisplay(t.amount, t.currency);
      if (converted === null) {
        unconvertible.push({
          kind: 'TRANSPORT_COST',
          id: String(t._id),
          currency: t.currency,
          amount: t.amount,
        });
      } else {
        transportTotal += converted;
      }
      return {
        id: String(t._id),
        fromCity: t.fromCity,
        toCity: t.toCity,
        mode: t.mode ?? null,
        originalAmount: t.amount,
        originalCurrency: t.currency,
        convertedAmount: converted === null ? null : roundMoney(converted),
      };
    });

    const dailyTotal = sumCategories(overall);

    // 8. Warnings the frontend can show
    const warnings: string[] = [];
    if (rates?.isStale) {
      warnings.push(
        `Exchange rates could not be refreshed. Showing the last saved rates from ${rates.fetchedAt.toISOString()}.`,
      );
    }
    if (unconvertible.length > 0) {
      warnings.push(
        `${unconvertible.length} item(s) use a currency without an available exchange rate and are not included in the totals.`,
      );
    }

    return {
      itineraryId: String(it._id),
      currency: display,
      totals: {
        dailyBudget: roundMoney(dailyTotal),
        intercityTransport: roundMoney(transportTotal),
        grandTotal: roundMoney(dailyTotal + transportTotal),
      },
      byCategory: roundCategories(overall),
      cityGroups,
      days: dayRows,
      transportCosts: transportRows,
      exchangeRates: rates
        ? {
            base: rates.base,
            fetchedAt: rates.fetchedAt,
            isStale: rates.isStale,
            // multiplier used for each currency: amount x multiplier = amount in the display currency
            conversionRates: usedRates,
          }
        : null,
      isComplete: unconvertible.length === 0,
      unconvertible,
      warnings,
    };
  }
}
