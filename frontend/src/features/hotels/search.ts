// Owner: M4 (Req: HTL-11, HTL-12)
export const SEARCH_KEYS = [
  'city',
  'country',
  'checkIn',
  'checkOut',
  'guests',
  'rooms',
  'minPrice',
  'maxPrice',
  'minRating',
  'sortBy',
  'order',
] as const;

export type SearchKey = (typeof SEARCH_KEYS)[number];
export type HotelSearchValues = Partial<Record<SearchKey, string>>;

type RawParams = Record<string, string | string[] | undefined>;

export function firstValue(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

// keeps only the known search keys, with non-empty values
export function pickSearchValues(raw: RawParams): HotelSearchValues {
  const out: HotelSearchValues = {};
  for (const key of SEARCH_KEYS) {
    const value = firstValue(raw[key])?.trim();
    if (value) out[key] = value;
  }
  return out;
}

export function buildQuery(values: HotelSearchValues, page?: number): URLSearchParams {
  const qs = new URLSearchParams();
  for (const key of SEARCH_KEYS) {
    const value = values[key];
    if (!value) continue;
    if (key === 'order' && !values.sortBy) continue;
    qs.set(key, value);
  }
  if (page && page > 1) qs.set('page', String(page));
  return qs;
}
