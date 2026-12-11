/** Frontend shapes. contract.ts converts the backend JSON into these. */
export type Visibility = 'public' | 'private';
export const CATEGORIES = ['food', 'accommodation', 'transport', 'activities'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = {
  food: 'Food',
  accommodation: 'Accommodation',
  transport: 'In-city transport',
  activities: 'Activities',
};
export const TRANSPORT_MODES = ['flight', 'train', 'bus', 'car', 'ferry', 'other'] as const;
export const MAX_DAYS = 60;
export const MAX_TITLE = 100;
export const MAX_ACTIVITY_IMAGES = 5;

export type Img = { id: string; url: string };

export type Activity = {
  id: string;
  name: string; // backend field: title
  description: string;
  startTime: string; // "HH:mm" or ''
  endTime: string;
  location: string;
  images: Img[];
};

export type BudgetEntry = { id: string; category: Category; amount: number; currency: string };

export type Day = {
  id: string;
  dayNumber: number;
  date: string;
  city: string;
  title: string;
  activities: Activity[];
  budgets: BudgetEntry[]; // backend field: budgetEntries
};

export type TransportCost = {
  id: string;
  mode: string;
  fromCity: string;
  toCity: string;
  amount: number;
  currency: string;
};

export type Person = { id: string; name: string };

export type Itinerary = {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  endDate: string | null;
  visibility: Visibility;
  hidden: boolean;
  dayCount: number;
  updatedAt: string;
  days: Day[];
  transportCosts: TransportCost[];
  author: Person | null; // only on public itineraries
  clonedFrom: Person | null;
};

export type BudgetSummary = {
  currency: string;
  total: number; // totals.grandTotal
  dailyTotal: number; // totals.dailyBudget
  transportTotal: number; // totals.intercityTransport
  byCategory: { category: Category; total: number }[];
  byDay: { dayId: string; dayNumber: number; total: number }[];
  byGroup: { city: string; fromDay: number; toDay: number; total: number }[]; // backend cityGroups[]
  rateDate: string | null;
  stale: boolean; // exchangeRates.isStale
  complete: boolean; // isComplete
  warnings: string[];
};

export type CityGroup = {
  key: string;
  city: string;
  days: Day[];
  firstDay: number;
  lastDay: number;
};

export type LookupHotel = {
  id: string; name: string; city: string; stars: number | null; rating: number | null;
  pricePerNight: number | null; currency: string | null; photo: string | null;
};

export type LookupFlight = {
  id: string; returnFlightId?: string | null; airline: string; flightNumber: string; from: string; to: string;
  departureUtc: string; arrivalUtc: string; fromZone: string | null; toZone: string | null;
  price: number | null; currency: string | null;
};
