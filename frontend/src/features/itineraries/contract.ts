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
  return { id: str(o.id), category: normalizeCategory(o.category), amount: num(o.amount), currency: str(o.currency, 'EGP') };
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
    amount: num(o.amount), currency: str(o.currency, 'EGP'),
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
    currency: str(o.currency, 'EGP'),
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

export function itemsOf(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const o = obj(raw);
  if (Array.isArray(o.items)) return o.items;
  if (Array.isArray(o.data)) return o.data;
  if (Array.isArray(o.results)) return o.results;
  const results = obj(o.results);
  if (Array.isArray(results.data)) return results.data;
  if (Array.isArray(results.items)) return results.items;
  return [];
}

export function normalizeLookupHotel(raw: unknown): LookupHotel {
  const o = obj(raw);
  const photo = o.photo ?? arr(o.photos)[0];
  return {
    id: str(o.hotelId ?? o.id ?? o._id),
    name: str(o.name),
    city: str(obj(o.city).name ?? o.city ?? o.city_id),
    stars: numOrNull(o.starClass ?? o.stars ?? o.starRating),
    rating: numOrNull(o.averageRating ?? o.rating),
    pricePerNight: numOrNull(o.pricePerNight ?? o.lowestPrice ?? o.minPrice ?? o.price),
    currency: o.currency ? str(o.currency) : null,
    photo: photo ? str(typeof photo === 'string' ? photo : obj(photo).url) : null,
  };
}

function cheapestCabin(leg: R): { price: number | null; currency: string | null } {
  let bestPrice: number | null = null;
  let bestCurrency: string | null = null;
  for (const c of arr(leg.cabins)) {
    const p = numOrNull(c.price);
    if (p != null && (bestPrice == null || p < bestPrice)) {
      bestPrice = p;
      bestCurrency = c.currency ? str(c.currency) : null;
    }
  }
  return { price: bestPrice, currency: bestCurrency };
}

export function normalizeLookupFlight(raw: unknown): LookupFlight {
  const o = obj(raw);
  const isPair = Boolean(o.outbound && typeof o.outbound === 'object');
  const leg = isPair ? obj(o.outbound) : o;
  const ret = isPair && o.return && typeof o.return === 'object' ? obj(o.return) : null;
  const dep = obj(leg.departureAirport ?? leg.origin);
  const arv = obj(leg.arrivalAirport ?? leg.destination);
  const fare = obj(o.searchFare ?? leg.searchFare);
  const outBest = cheapestCabin(leg);
  const retBest = ret ? cheapestCabin(ret) : { price: null, currency: null };
  const pairPrice =
    outBest.price != null && retBest.price != null ? outBest.price + retBest.price : outBest.price;
  const price = numOrNull(
    fare.amount ?? leg.price ?? leg.lowestPrice ?? leg.minPrice ?? (isPair ? pairPrice : outBest.price),
  );
  const currency =
    (fare.currency ? str(fare.currency) : null) ??
    (leg.currency ? str(leg.currency) : null) ??
    outBest.currency;

  return {
    id: str(leg.id ?? leg._id),
    returnFlightId: ret ? str(ret.id ?? ret._id) || null : null,
    airline: str(obj(leg.airline).name ?? leg.airline ?? leg.airlineName),
    flightNumber: str(leg.flightNumber),
    from: str(dep.iataCode ?? dep.code ?? dep.iata ?? leg.from),
    to: str(arv.iataCode ?? arv.code ?? arv.iata ?? leg.to),
    departureUtc: str(leg.departureTime ?? leg.departureUtc),
    arrivalUtc: str(leg.arrivalTime ?? leg.arrivalUtc),
    fromZone: dep.timeZone ? str(dep.timeZone) : null,
    toZone: arv.timeZone ? str(arv.timeZone) : null,
    price,
    currency,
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
export const IMAGE_FIELD = 'file'; // TODO: multipart field name of POST /activities/:id/images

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
if (sp.q) p.set('q', sp.q);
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
  const p = new URLSearchParams({
    group: String(v.groupIndex + 1), // backend expects 1-based group index
    guests: String(v.guests),
    rooms: String(v.rooms),
  });
  if (v.checkIn) p.set('checkIn', v.checkIn);
  if (v.checkOut) p.set('checkOut', v.checkOut);
  return p.toString();
}

const CABIN_TO_WIRE: Record<string, string> = {
  ECONOMY: 'ECONOMY',
  PREMIUM_ECONOMY: 'PREMIUM_ECONOMY',
  'PREMIUM ECONOMY': 'PREMIUM_ECONOMY',
  BUSINESS: 'BUSINESS',
  FIRST: 'FIRST',
};

export function flightLookupQuery(v: {
  origin: string; tripType: 'one-way' | 'round-trip'; departDate: string; returnDate: string;
  adults: number; children: number; infants: number; cabin: string;
}) {
  const p = new URLSearchParams({
    origin: v.origin.trim().toUpperCase(),
    departureDate: v.departDate,
    adults: String(v.adults),
    children: String(v.children),
    infants: String(v.infants),
  });
  if (v.tripType === 'round-trip' && v.returnDate) p.set('returnDate', v.returnDate);
  const cabinWire = CABIN_TO_WIRE[v.cabin.trim().toUpperCase()];
  if (cabinWire) p.set('cabinClass', cabinWire);
  return p.toString();
}
