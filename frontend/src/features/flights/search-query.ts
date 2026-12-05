export const CABINS = {
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'Premium economy',
  BUSINESS: 'Business',
  FIRST: 'First',
} as const;

export const TRIP_FIELDS = [
  'origin',
  'destination',
  'departureDate',
  'returnDate',
  'adults',
  'children',
  'infants',
  'cabinClass',
] as const;
export const FILTER_FIELDS = ['minPrice', 'maxPrice', 'sortBy', 'order'] as const;
const SEARCH_FIELDS = [...TRIP_FIELDS, ...FILTER_FIELDS, 'passengers', 'page'] as const;

export type SearchField = (typeof SEARCH_FIELDS)[number];
export type SearchErrors = Partial<Record<SearchField, string>>;
export type SearchParams = Record<string, string | string[] | undefined>;
export type SearchValues = Record<SearchField, string>;

const countFields = ['adults', 'children', 'infants'] as const;
const sortKeys = ['price', 'duration', 'departureTime'];

export function readSearchParams(raw: SearchParams) {
  const params = new URLSearchParams();
  const errors: SearchErrors = {};
  for (const field of SEARCH_FIELDS) {
    const value = field === 'cabinClass' ? (raw.cabinClass ?? raw.cabin) : raw[field];
    if (Array.isArray(value)) errors[field] = 'Use one value for this field.';
    const firstValue = (Array.isArray(value) ? value[0] : value)?.trim();
    if (firstValue) {
      params.set(
        field,
        field === 'origin' || field === 'destination' ? firstValue.toUpperCase() : firstValue,
      );
    }
  }
  const attempted = ['origin', 'destination', 'departureDate', 'returnDate'].some(
    (field) => raw[field] !== undefined,
  );
  if (!params.has('passengers') && !countFields.some((field) => params.has(field))) {
    params.set('adults', '1');
  }
  const values = Object.fromEntries(
    SEARCH_FIELDS.map((field) => [field, params.get(field) ?? '']),
  ) as SearchValues;
  values.adults = params.get('adults') ?? params.get('passengers') ?? '1';
  values.children ||= '0';
  values.infants ||= '0';
  values.sortBy ||= 'departureTime';
  values.order ||= 'asc';
  return {
    attempted,
    roundTrip: params.has('returnDate'),
    params,
    values,
    errors: { ...(attempted && validateSearch(params)), ...errors },
  };
}

export function validateSearch(
  params: URLSearchParams,
  roundTrip = params.has('returnDate'),
): SearchErrors {
  const errors: SearchErrors = {};
  const origin = params.get('origin') ?? '';
  const destination = params.get('destination') ?? '';
  if (!/^[A-Z]{3}$/.test(origin)) errors.origin = 'Choose a departure airport.';
  if (!/^[A-Z]{3}$/.test(destination)) errors.destination = 'Choose an arrival airport.';
  else if (origin === destination) errors.destination = 'Choose a different arrival airport.';

  if (!isDate(params.get('departureDate'))) errors.departureDate = 'Enter a valid departure date.';
  if (roundTrip && !isDate(params.get('returnDate')))
    errors.returnDate = 'Enter a valid return date.';

  Object.assign(errors, validatePassengerCounts(params));

  const cabin = params.get('cabinClass');
  if (cabin && !Object.hasOwn(CABINS, cabin))
    errors.cabinClass = 'Choose an available cabin class.';
  for (const field of ['minPrice', 'maxPrice'] as const) {
    if (params.has(field) && !isPrice(params.get(field))) {
      errors[field] = 'Enter a nonnegative amount with up to two decimal places.';
    }
  }
  if (
    !errors.minPrice &&
    !errors.maxPrice &&
    params.has('minPrice') &&
    params.has('maxPrice') &&
    Number(params.get('minPrice')) > Number(params.get('maxPrice'))
  ) {
    errors.maxPrice = 'Maximum price must be at least the minimum.';
  }
  if (params.has('sortBy') && !sortKeys.includes(params.get('sortBy')!))
    errors.sortBy = 'Choose a valid sort option.';
  if (params.has('order') && !['asc', 'desc'].includes(params.get('order')!))
    errors.sortBy = 'Choose a valid sort direction.';
  if (params.has('page') && !validCount(params.get('page'), 1))
    errors.page = 'Enter a positive page number.';
  return errors;
}

export function validatePassengerCounts(params: URLSearchParams): SearchErrors {
  const errors: SearchErrors = {};
  if (params.has('passengers')) {
    if (countFields.some((field) => params.has(field))) {
      errors.adults =
        'Use either a seated passenger count or separate adult, child and infant counts.';
    } else if (!validCount(params.get('passengers'), 1)) {
      errors.adults = 'Enter at least one seated passenger as a whole number.';
    }
  } else {
    const adults = params.get('adults');
    const children = params.get('children') ?? '0';
    const infants = params.get('infants') ?? '0';
    if (!validCount(adults, 1)) errors.adults = 'Enter at least one adult as a whole number.';
    if (!validCount(children) || !Number.isSafeInteger(Number(adults) + Number(children))) {
      errors.children = 'Enter a supported whole number of children.';
    }
    if (!validCount(infants)) errors.infants = 'Enter a whole number of infants, zero or more.';
    else if (validCount(adults, 1) && Number(infants) > Number(adults))
      errors.infants = 'Infants cannot outnumber adults.';
  }

  return errors;
}

function isDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(instant.getTime()) && instant.toISOString().slice(0, 10) === value;
}

function validCount(value: string | null, minimum = 0) {
  return !!value && Number.isSafeInteger(Number(value)) && Number(value) >= minimum;
}

function isPrice(value: string | null) {
  const number = Number(value);
  return (
    !!value &&
    Number.isFinite(number) &&
    number >= 0 &&
    Number(number.toFixed(2)) === number &&
    Number.isSafeInteger(Math.round(number * 100))
  );
}

export function editSearch(applied: string, fields: ReadonlyArray<SearchField>, changes: FormData) {
  const params = new URLSearchParams(applied);
  for (const field of fields) {
    const value = String(changes.get(field) ?? '').trim();
    if (value) params.set(field, value);
    else params.delete(field);
  }
  if (fields.includes('adults')) params.delete('passengers');
  params.delete('page');
  return params;
}

export function withPage(query: string, page: number) {
  const params = new URLSearchParams(query);
  params.set('page', String(page));
  return params.toString();
}

export function detailsQuery(
  query: string,
  selection: {
    cabinId?: string;
    cabinClass?: string;
    returnFlightId?: string;
    returnCabinId?: string;
  },
) {
  const search = new URLSearchParams(query);
  const { cabinClass, ...selectionIds } = selection;
  const handoff = new URLSearchParams({
    adults: search.get('adults') ?? search.get('passengers') ?? '1',
    children: search.get('children') ?? '0',
    infants: search.get('infants') ?? '0',
  });
  const cabin = cabinClass ?? search.get('cabinClass');
  if (cabin) handoff.set('cabin', cabin);
  for (const field of ['departureDate', 'returnDate']) {
    const value = search.get(field);
    if (value !== null) handoff.set(field, value);
  }
  for (const [field, value] of Object.entries(selectionIds)) {
    if (value) handoff.set(field, value);
  }
  return handoff.toString();
}
