/**
 * THE ONE FILE that knows the backend's JSON shapes.
 * Confirmed from your real Swagger responses: itinerary list/detail, activity, budget entry,
 * transport cost, budget summary, public detail, clone.
 * NOT yet confirmed (no sample sent): request bodies, hotel/flight lookup results — marked TODO.
 */
import type {
  Activity, BudgetEntry, BudgetSummary, Category, Day, Img, Itinerary, LookupFlight, LookupHotel,
  Person, TransportCost,
} from './types';

type R = Record<string, unknown>;
const obj = (v: unknown): R => (v && typeof v === 'object' ? (v as R) : {});
const arr = (v: unknown): R[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, d = ''): string => (v == null ? d : String(v));
const num = (v: unknown, d = 0): number => {
  const x = Number(v);
  return v == null || v === '' || !Number.isFinite(x) ? d : x;
};
const numOrNull = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const date10 = (v: unknown): string => str(v).slice(0, 10);

/* ---------- categories: backend uses FOOD / ACCOMMODATION / LOCAL_TRANSPORT / ACTIVITIES ---------- */
const FROM_WIRE: Record<string, Category> = {
  FOOD: 'food', ACCOMMODATION: 'accommodation', LOCAL_TRANSPORT: 'transport', ACTIVITIES: 'activities',
};
const TO_WIRE: Record<Category, string> = {
  food: 'FOOD', accommodation: 'ACCOMMODATION', transport: 'LOCAL_TRANSPORT', activities: 'ACTIVITIES',
};
export const normalizeCategory = (v: unknown): Category => FROM_WIRE[str(v).toUpperCase()] ?? 'activities';
export const categoryWire = (c: Category): string => TO_WIRE[c];

/* ---------- backend JSON -> frontend shapes ---------- */
function image(raw: unknown): Img {
  const o = obj(raw);
  return { id: str(o.id), url: str(o.url) }; // url is already absolute: http://localhost:3003/uploads/...
}

function activity(raw: unknown): Activity {
  const o = obj(raw);
  return {
    id: str(o.id),
    name: str(o.title),
    description: str(o.description),
    startTime: str(o.startTime),
    endTime: str(o.endTime),
    location: str(o.location),
    images: arr(o.images).map(image),
  };
}

function budget(raw: unknown): BudgetEntry {
  const o = obj(raw);
  return { id: str(o.id), category: normalizeCategory(o.category), amount: num(o.amount), currency: str(o.currency, 'USD') };
}

function day(raw: unknown, i: number): Day {
  const o = obj(raw);
  return {
    id: str(o.id),
    dayNumber: num(o.dayNumber, i + 1),
    date: date10(o.date),
    city: str(o.city),
    title: str(o.title),
    activities: arr(o.activities).map(activity),
    budgets: arr(o.budgetEntries).map(budget),
  };
}

function transport(raw: unknown): TransportCost {
  const o = obj(raw);
  return {
    id: str(o.id), mode: str(o.mode), fromCity: str(o.fromCity), toCity: str(o.toCity),
    amount: num(o.amount), currency: str(o.currency, 'USD'),
  };
}

export function normalizeItinerary(raw: unknown): Itinerary {
  const o = obj(raw);
  const days = arr(o.days).map(day).sort((a, b) => a.dayNumber - b.dayNumber);
  const author: Person | null = o.author ? { id: str(obj(o.author).id), name: str(obj(o.author).name, 'Unknown traveller') } : null;
  const cf = o.clonedFrom ? obj(o.clonedFrom) : null; // { itineraryId, ownerId, ownerName, title }
  return {
    id: str(o.id),
    title: str(o.title),
    countries: (Array.isArray(o.countries) ? o.countries : []).map(String),
    startDate: date10(o.startDate),
    endDate: o.endDate ? date10(o.endDate) : null,
    visibility: str(o.visibility).toUpperCase() === 'PUBLIC' ? 'public' : 'private',
    hidden: Boolean(o.isHidden),
    dayCount: num(o.totalDays, days.length),
    updatedAt: str(o.updatedAt ?? o.createdAt), // the list endpoint only sends createdAt
    days,
    transportCosts: arr(o.transportCosts).map(transport),
    author,
    clonedFrom: cf ? { id: str(cf.ownerId), name: str(cf.ownerName, 'Unknown traveller') } : null,
  };
}

export function normalizeSummary(raw: unknown): BudgetSummary {
  const o = obj(raw);
  const totals = obj(o.totals);
  const rates = obj(o.exchangeRates);
  const unconvertible = (Array.isArray(o.unconvertible) ? o.unconvertible : []).map((x) => `Could not convert: ${typeof x === 'string' ? x : JSON.stringify(x)}`);
  return {
    currency: str(o.currency, 'USD'),
    total: num(totals.grandTotal),
    dailyTotal: num(totals.dailyBudget),
    transportTotal: num(totals.intercityTransport),
    byCategory: Object.entries(obj(o.byCategory)).map(([k, v]) => ({ category: normalizeCategory(k), total: num(v) })),
    byDay: arr(o.days).map((d) => ({ dayId: str(d.dayId), dayNumber: num(d.dayNumber), total: num(d.total) })),
    byGroup: arr(o.cityGroups).map((g) => ({ city: str(g.city), fromDay: num(g.fromDay), toDay: num(g.toDay), total: num(g.total) })),
    rateDate: rates.fetchedAt ? date10(rates.fetchedAt) : null,
    stale: Boolean(rates.isStale),
    complete: o.isComplete !== false,
    warnings: [...(Array.isArray(o.warnings) ? o.warnings : []).map(String), ...unconvertible],
  };
}

/* TODO: hotel / flight lookup results — no sample yet, so these are tolerant guesses */
export function itemsOf(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  return arr(obj(raw).items ?? obj(raw).data ?? obj(raw).results);
}
export function normalizeLookupHotel(raw: unknown): LookupHotel {
  const o = obj(raw);
  const photo = arr(o.photos)[0] as unknown;
  return {
    id: str(o.id), name: str(o.name), city: str(obj(o.city).name ?? o.city),
    stars: numOrNull(o.stars ?? o.starRating), rating: numOrNull(o.averageRating ?? o.rating),
    pricePerNight: numOrNull(o.pricePerNight ?? o.lowestPrice ?? o.minPrice ?? o.price),
    currency: o.currency ? str(o.currency) : null,
    photo: photo ? str(typeof photo === 'string' ? photo : obj(photo).url) : null,
  };
}
export function normalizeLookupFlight(raw: unknown): LookupFlight {
  const o = obj(raw);
  const dep = obj(o.departureAirport ?? o.origin);
  const arv = obj(o.arrivalAirport ?? o.destination);
  return {
    id: str(o.id), airline: str(obj(o.airline).name ?? o.airline ?? o.airlineName), flightNumber: str(o.flightNumber),
    from: str(dep.code ?? dep.iata ?? o.from), to: str(arv.code ?? arv.iata ?? o.to),
    departureUtc: str(o.departureTime ?? o.departureUtc), arrivalUtc: str(o.arrivalTime ?? o.arrivalUtc),
    fromZone: dep.timeZone ? str(dep.timeZone) : null, toZone: arv.timeZone ? str(arv.timeZone) : null,
    price: numOrNull(o.price ?? o.lowestPrice ?? o.minPrice), currency: o.currency ? str(o.currency) : null,
  };
}

/* ---------- frontend values -> request bodies (check "Request body > Schema" in Swagger) ---------- */
export type ItineraryFormValues = { title: string; countries: string[]; startDate: string };
export const itineraryPayload = (v: ItineraryFormValues) => ({ title: v.title.trim(), countries: v.countries, startDate: v.startDate });
export const visibilityPayload = (v: 'public' | 'private') => ({ visibility: v.toUpperCase() }); // PUBLIC / PRIVATE
export const dayPayload = (v: { city: string; title: string }) => ({ city: v.city, title: v.title.trim() });
export const reorderPayload = (dayIds: string[]) => ({ dayIds }); // TODO: confirm body name

export type ActivityValues = { name: string; description: string; startTime: string; endTime: string; location: string };
export function activityPayload(v: ActivityValues) {
  const p: Record<string, unknown> = { title: v.name.trim(), description: v.description.trim() };
  if (v.startTime) p.startTime = v.startTime;
  if (v.endTime) p.endTime = v.endTime;
  if (v.location.trim()) p.location = v.location.trim();
  return p;
}
export const IMAGE_FIELD = 'files'; // TODO: multipart field name of POST /activities/:id/images

export type BudgetValues = { category: Category; amount: string; currency: string };
export const budgetPayload = (v: BudgetValues) => ({ category: categoryWire(v.category), amount: Number(v.amount), currency: v.currency });

export type TransportValues = { mode: string; fromCity: string; toCity: string; amount: string; currency: string };
export const transportPayload = (v: TransportValues) => ({
  mode: v.mode, fromCity: v.fromCity, toCity: v.toCity, amount: Number(v.amount), currency: v.currency,
});

/* ---------- query strings ---------- */
export type DurationBucket = '' | '1-3' | '4-7' | '8-14' | '15+';
export const DURATION_OPTIONS: { value: DurationBucket; label: string }[] = [
  { value: '', label: 'Any duration' }, { value: '1-3', label: '1-3 days' }, { value: '4-7', label: '4-7 days' },
  { value: '8-14', label: '8-14 days' }, { value: '15+', label: '15+ days' },
];
export function publicSearchQuery(sp: { q?: string; duration?: string; country?: string; city?: string; page?: number }) {
  const p = new URLSearchParams(); // TODO: confirm parameter names
  if (sp.q) p.set('keyword', sp.q);
  if (sp.country) p.set('country', sp.country);
  if (sp.city) p.set('city', sp.city);
  if (sp.duration) {
    const [min, max] = sp.duration === '15+' ? ['15', ''] : sp.duration.split('-');
    if (min) p.set('minDays', min);
    if (max) p.set('maxDays', max);
  }
  p.set('page', String(sp.page ?? 1));
  p.set('pageSize', '10');
  return p.toString();
}
export function hotelLookupQuery(v: { groupIndex: number; city: string; checkIn: string; checkOut: string; guests: number; rooms: number }) {
  // TODO: confirm parameter names of GET /itineraries/:id/hotels
  return new URLSearchParams({
    groupIndex: String(v.groupIndex), city: v.city, checkIn: v.checkIn, checkOut: v.checkOut,
    guests: String(v.guests), rooms: String(v.rooms),
  }).toString();
}
export function flightLookupQuery(v: {
  origin: string; tripType: 'one-way' | 'round-trip'; departDate: string; returnDate: string;
  adults: number; children: number; infants: number; cabin: string;
}) {
  // TODO: confirm parameter names of GET /itineraries/:id/flights
  const p = new URLSearchParams({
    origin: v.origin, tripType: v.tripType, departDate: v.departDate,
    adults: String(v.adults), children: String(v.children), infants: String(v.infants),
  });
  if (v.tripType === 'round-trip' && v.returnDate) p.set('returnDate', v.returnDate);
  if (v.cabin) p.set('cabin', v.cabin);
  return p.toString();
}
