import { Types } from 'mongoose';
import { Visibility } from '../common/enums';
import { addDays } from './utils/date.util';

// Shape of an itinerary after `.lean()` (a plain object from MongoDB)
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

// Day number and date are DERIVED from position + startDate, never stored.
// This is why reordering or deleting a day can never leave wrong numbers behind.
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

// Full detail response
export function toItineraryResponse(it: ItineraryLean) {
  const days = buildDays(it);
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
    cityGroups: buildCityGroups(days),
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
