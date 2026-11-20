import { Types } from 'mongoose';
import { BudgetCategory, Visibility } from '../common/enums';
import { addDays } from './utils/date.util';

// Shapes of documents after `.lean()` (plain objects from MongoDB)
export interface ItineraryLean {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  title: string;
  countries: string[];
  startDate: string;
  visibility: Visibility;
  isHidden: boolean;
  days: { _id: Types.ObjectId; city: string; title?: string }[];
  clonedFrom?: {
    itineraryId: Types.ObjectId;
    ownerId: Types.ObjectId;
    ownerName?: string;
    title: string;
  } | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ActivityLean {
  _id: Types.ObjectId;
  itineraryId: Types.ObjectId;
  dayId: Types.ObjectId;
  title: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  order: number;
  images?: { _id: Types.ObjectId; url: string; filename?: string }[];
  createdAt?: Date;
}

export interface BudgetLean {
  _id: Types.ObjectId;
  itineraryId: Types.ObjectId;
  dayId: Types.ObjectId;
  category: BudgetCategory;
  amount: number;
  currency: string;
  description?: string;
  createdAt?: Date;
}

export interface TransportCostLean {
  _id: Types.ObjectId;
  itineraryId: Types.ObjectId;
  fromCity: string;
  toCity: string;
  mode?: string;
  amount: number;
  currency: string;
  description?: string;
  createdAt?: Date;
}

// ITN-27 (bonus): a confirmed booking attached to a day
export interface BookingLinkLean {
  _id: Types.ObjectId;
  itineraryId: Types.ObjectId;
  dayId: Types.ObjectId;
  bookingType: string;
  bookingId: Types.ObjectId;
  status?: string;
  reference?: string;
  createdAt?: Date;
}

export interface ItineraryExtras {
  activities?: ActivityLean[];
  budgetEntries?: BudgetLean[];
  transportCosts?: TransportCostLean[];
}

// ───────────── children ─────────────

export function toActivityResponse(a: ActivityLean) {
  return {
    id: String(a._id),
    itineraryId: String(a.itineraryId),
    dayId: String(a.dayId),
    title: a.title,
    description: a.description ?? null,
    startTime: a.startTime ?? null,
    endTime: a.endTime ?? null,
    location: a.location ?? null,
    order: a.order,
    images: (a.images ?? []).map((img) => ({
      id: String(img._id),
      url: img.url,
    })),
    createdAt: a.createdAt,
  };
}

export function toBudgetResponse(b: BudgetLean) {
  return {
    id: String(b._id),
    itineraryId: String(b.itineraryId),
    dayId: String(b.dayId),
    category: b.category,
    amount: b.amount,
    currency: b.currency,
    description: b.description ?? null,
    createdAt: b.createdAt,
  };
}

export function toTransportCostResponse(t: TransportCostLean) {
  return {
    id: String(t._id),
    itineraryId: String(t.itineraryId),
    fromCity: t.fromCity,
    toCity: t.toCity,
    mode: t.mode ?? null,
    amount: t.amount,
    currency: t.currency,
    description: t.description ?? null,
    createdAt: t.createdAt,
  };
}

export function toBookingLinkResponse(l: BookingLinkLean) {
  return {
    id: String(l._id),
    itineraryId: String(l.itineraryId),
    dayId: String(l.dayId),
    bookingType: l.bookingType,
    bookingId: String(l.bookingId),
    status: l.status ?? null, // status when it was attached
    reference: l.reference ?? null,
    attachedAt: l.createdAt,
  };
}

// Activities with a start time come first (earliest first), then the rest by their order
function byTimeThenOrder(a: ActivityLean, b: ActivityLean): number {
  if (a.startTime && b.startTime && a.startTime !== b.startTime) {
    return a.startTime < b.startTime ? -1 : 1;
  }
  if (a.startTime && !b.startTime) return -1;
  if (!a.startTime && b.startTime) return 1;
  return a.order - b.order;
}

// ───────────── itinerary ─────────────

// Day number and date are DERIVED from position + startDate, never stored.
export function buildDays(it: ItineraryLean) {
  return (it.days ?? []).map((day, index) => ({
    id: String(day._id),
    dayNumber: index + 1,
    date: addDays(it.startDate, index),
    city: day.city,
    title: day.title ?? null,
  }));
}

// ITN-09: consecutive days in the same city become one group
export function buildCityGroups(days: ReturnType<typeof buildDays>) {
  const groups: {
    city: string;
    fromDay: number;
    toDay: number;
    startDate: string;
    endDate: string;
    dayIds: string[];
  }[] = [];

  for (const day of days) {
    const last = groups[groups.length - 1];
    if (last && last.city === day.city) {
      last.toDay = day.dayNumber;
      last.endDate = day.date;
      last.dayIds.push(day.id);
    } else {
      groups.push({
        city: day.city,
        fromDay: day.dayNumber,
        toDay: day.dayNumber,
        startDate: day.date,
        endDate: day.date,
        dayIds: [day.id],
      });
    }
  }
  return groups;
}

// Full detail response. `extras` are the children loaded by the service.
// `bookingLinks` is only passed for the OWNER's view: when it is left out (public view),
// the days carry no "bookings" key at all, so booking info is never exposed publicly.
export function toItineraryResponse(
  it: ItineraryLean,
  extras: ItineraryExtras = {},
  bookingLinks?: BookingLinkLean[],
) {
  const baseDays = buildDays(it);
  const activities = extras.activities ?? [];
  const budgetEntries = extras.budgetEntries ?? [];
  const transportCosts = extras.transportCosts ?? [];

  const days = baseDays.map((day) => ({
    ...day,
    activities: activities
      .filter((a) => String(a.dayId) === day.id)
      .sort(byTimeThenOrder)
      .map(toActivityResponse),
    budgetEntries: budgetEntries
      .filter((b) => String(b.dayId) === day.id)
      .map(toBudgetResponse),
    ...(bookingLinks
      ? {
          bookings: bookingLinks
            .filter((l) => String(l.dayId) === day.id)
            .map(toBookingLinkResponse),
        }
      : {}),
  }));

  return {
    id: String(it._id),
    ownerId: String(it.ownerId),
    title: it.title,
    countries: it.countries,
    startDate: it.startDate,
    endDate: days.length ? days[days.length - 1].date : null,
    visibility: it.visibility,
    isHidden: it.isHidden,
    totalDays: days.length,
    days,
    cityGroups: buildCityGroups(baseDays),
    transportCosts: transportCosts.map(toTransportCostResponse),
    clonedFrom: it.clonedFrom ?? null,
    createdAt: it.createdAt,
    updatedAt: it.updatedAt,
  };
}

// Lighter version for lists (no day details)
export function toItinerarySummary(it: ItineraryLean) {
  const days = buildDays(it);
  return {
    id: String(it._id),
    title: it.title,
    countries: it.countries,
    cities: [...new Set(days.map((d) => d.city))],
    startDate: it.startDate,
    endDate: days.length ? days[days.length - 1].date : null,
    visibility: it.visibility,
    isHidden: it.isHidden,
    totalDays: days.length,
    clonedFrom: it.clonedFrom ?? null,
    createdAt: it.createdAt,
  };
}
