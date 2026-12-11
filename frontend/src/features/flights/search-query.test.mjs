import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detailsQuery,
  editSearch,
  FILTER_FIELDS,
  readSearchParams,
  TRIP_FIELDS,
  validateSearch,
  withPage,
} from './search-query.ts';

const route = { origin: 'CAI', destination: 'LHR', departureDate: '2027-07-01' };
const form = (fields) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

test('builds a one-way request and normalizes IATA codes', () => {
  const search = readSearchParams({ ...route, destination: ' lhr ' });
  assert.equal(search.attempted, true);
  assert.equal(search.roundTrip, false);
  assert.deepEqual(search.errors, {});
  assert.deepEqual(Object.fromEntries(search.params), { ...route, adults: '1' });
});

test('does not search for an untouched or passenger-only prefill URL', () => {
  assert.equal(readSearchParams({}).attempted, false);
  const prefill = readSearchParams({ adults: '2', cabinClass: 'BUSINESS' });
  assert.equal(prefill.attempted, false);
  assert.equal(prefill.values.adults, '2');
  assert.equal(prefill.values.cabinClass, 'BUSINESS');
});

test('preserves legacy itinerary passengers and cabin when paginating', () => {
  const search = readSearchParams({ ...route, passengers: '2', cabinClass: 'BUSINESS' });
  const next = new URLSearchParams(withPage(search.params.toString(), 2));
  assert.equal(search.values.adults, '2');
  assert.equal(next.get('passengers'), '2');
  assert.equal(next.get('cabinClass'), 'BUSINESS');
  assert.equal(next.get('page'), '2');
  assert.equal(next.has('adults'), false);
});

test('rejects mixed passenger modes, missing adults, and too many infants', () => {
  assert.ok(readSearchParams({ ...route, passengers: '2', adults: '2' }).errors.adults);
  assert.ok(readSearchParams({ ...route, children: '1' }).errors.adults);
  assert.ok(readSearchParams({ ...route, adults: '0' }).errors.adults);
  assert.ok(readSearchParams({ ...route, adults: '1.5' }).errors.adults);
  assert.ok(readSearchParams({ ...route, adults: '1', infants: '2' }).errors.infants);
});

test('rejects malformed or equal airports and impossible dates', () => {
  assert.ok(readSearchParams({ ...route, origin: 'Cairo' }).errors.origin);
  assert.ok(readSearchParams({ ...route, destination: 'cai' }).errors.destination);
  assert.ok(readSearchParams({ ...route, departureDate: '2027-02-29' }).errors.departureDate);
  assert.ok(readSearchParams({ ...route, returnDate: '2027-07-40' }).errors.returnDate);
  assert.ok(readSearchParams({ ...route, origin: ['CAI', 'LHR'] }).errors.origin);
});

test('sends an earlier return calendar date for backend UTC pairing', () => {
  const search = readSearchParams({
    ...route,
    departureDate: '2027-07-02',
    returnDate: '2027-07-01',
  });
  assert.equal(search.roundTrip, true);
  assert.equal(search.params.get('returnDate'), '2027-07-01');
  assert.deepEqual(search.errors, {});
  assert.ok(validateSearch(readSearchParams(route).params, true).returnDate);
});

test('validates cabin, price precision, and both inclusive bounds', () => {
  assert.ok(readSearchParams({ ...route, cabinClass: 'STANDARD' }).errors.cabinClass);
  assert.ok(readSearchParams({ ...route, minPrice: '-1' }).errors.minPrice);
  assert.ok(readSearchParams({ ...route, minPrice: '1.001' }).errors.minPrice);
  assert.ok(readSearchParams({ ...route, minPrice: '300', maxPrice: '200' }).errors.maxPrice);
  assert.deepEqual(
    readSearchParams({ ...route, minPrice: '249.5', maxPrice: '249.50' }).errors,
    {},
  );
});

test('applies each server sort and preserves search criteria while resetting page', () => {
  const prior = readSearchParams({
    ...route,
    returnDate: '2027-07-06',
    adults: '2',
    cabinClass: 'FIRST',
    page: '3',
  }).params.toString();
  for (const sortBy of ['price', 'duration', 'departureTime']) {
    const next = editSearch(
      prior,
      FILTER_FIELDS,
      form({ minPrice: '0', maxPrice: '400', sortBy, order: 'desc' }),
    );
    assert.equal(next.get('sortBy'), sortBy);
    assert.equal(next.get('order'), 'desc');
    assert.equal(next.get('minPrice'), '0');
    assert.equal(next.get('maxPrice'), '400');
    assert.equal(next.get('returnDate'), '2027-07-06');
    assert.equal(next.get('cabinClass'), 'FIRST');
    assert.equal(next.has('page'), false);
    assert.deepEqual(validateSearch(next), {});
  }
});

test('switches to typed one-way search while retaining applied price filters', () => {
  const old = readSearchParams({
    ...route,
    returnDate: '2027-07-06',
    passengers: '2',
    maxPrice: '400',
    sortBy: 'price',
    page: '4',
  });
  const params = editSearch(
    old.params.toString(),
    TRIP_FIELDS,
    form({ ...route, adults: '3', cabinClass: 'ECONOMY' }),
  );
  assert.equal(params.get('adults'), '3');
  assert.equal(params.has('passengers'), false);
  assert.equal(params.has('returnDate'), false);
  assert.equal(params.has('page'), false);
  assert.equal(params.get('maxPrice'), '400');
  assert.equal(params.get('sortBy'), 'price');
});

test('preserves traveler counts, leg IDs, and cabin selections in the details handoff', () => {
  const search = readSearchParams({
    ...route,
    returnDate: '2027-07-06',
    adults: '2',
    children: '1',
    infants: '1',
    minPrice: '20',
  });
  const query = new URLSearchParams(
    detailsQuery(search.params.toString(), {
      cabinId: 'outbound-cabin',
      cabinClass: 'ECONOMY',
      returnFlightId: 'return-flight',
      returnCabinId: 'return-cabin',
    }),
  );
  assert.equal(query.get('adults'), '2');
  assert.equal(query.get('children'), '1');
  assert.equal(query.get('infants'), '1');
  assert.equal(query.get('returnDate'), '2027-07-06');
  assert.equal(query.get('cabin'), 'ECONOMY');
  assert.equal(query.has('cabinClass'), false);
  assert.equal(query.get('cabinId'), 'outbound-cabin');
  assert.equal(query.get('returnFlightId'), 'return-flight');
  assert.equal(query.get('returnCabinId'), 'return-cabin');
  assert.equal(query.has('minPrice'), false);
});

test('maps the frozen itinerary cabin name for API use, and sends typed counts to details', () => {
  const search = readSearchParams({ ...route, passengers: '3', cabin: 'BUSINESS' });
  assert.equal(search.params.get('cabinClass'), 'BUSINESS');
  assert.equal(search.params.has('cabin'), false);
  const details = new URLSearchParams(detailsQuery(search.params.toString(), {}));
  assert.equal(details.get('cabin'), 'BUSINESS');
  assert.equal(details.get('adults'), '3');
  assert.equal(details.get('children'), '0');
  assert.equal(details.get('infants'), '0');
  assert.equal(details.has('passengers'), false);
});
