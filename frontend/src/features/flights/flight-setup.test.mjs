import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === './search-query' ? './search-query.ts' : specifier, context);
  },
});
const { cabinClasses, cabinSetupPatch, cabinSetupSchema, cabinSetupValues, flightSetupSchema } =
  await import('./flight-setup-form.ts');
hooks.deregister();

const cairo = {
  _id: '6517565a201e4947dc8fa161',
  iata_code: 'CAI',
  name: 'Cairo',
  country_code: 'EG',
  time_zone: 'Africa/Cairo',
};
const heathrow = {
  _id: '6517565a201e4947dc8fa162',
  iata_code: 'LHR',
  name: 'Heathrow',
  country_code: 'GB',
  time_zone: 'Europe/London',
};
const validateFlight = flightSetupSchema([cairo, heathrow], () =>
  Date.parse('2026-12-07T00:00:00Z'),
);
const schedule = {
  flightNumber: '  m3-test  ',
  departureAirportId: cairo._id,
  arrivalAirportId: heathrow._id,
  departureDateTime: '2027-07-07T14:00',
  arrivalDateTime: '2027-07-07T12:30:20',
};
const cabin = {
  cabinClass: 'ECONOMY',
  seatCount: '120',
  price: '145.50',
  freeBaggageCount: '1',
  maxBagWeightKg: '23',
};

test('sends only the flight creation fields and normalizes wall times without adding offsets', () => {
  assert.deepEqual(validateFlight.parse({ ...schedule, airlineId: 'ignored' }), {
    flightNumber: 'M3-TEST',
    departureAirportId: cairo._id,
    arrivalAirportId: heathrow._id,
    departureDateTime: '2027-07-07T14:00:00',
    arrivalDateTime: '2027-07-07T12:30:20',
  });
});

test('requires a flight number and two known airports', () => {
  const result = validateFlight.safeParse({
    ...schedule,
    flightNumber: '   ',
    departureAirportId: '',
    arrivalAirportId: 'missing',
  });
  assert.equal(result.success, false);
  assert.deepEqual(
    result.error.issues.map((issue) => issue.path[0]),
    ['flightNumber', 'departureAirportId', 'arrivalAirportId'],
  );
});

test('rejects identical airports', () => {
  const result = validateFlight.safeParse({ ...schedule, arrivalAirportId: cairo._id });
  assert.equal(result.success, false);
  assert.ok(
    result.error.issues.some(
      (issue) =>
        issue.path[0] === 'arrivalAirportId' &&
        issue.message === 'Choose a different arrival airport.',
    ),
  );
});

test('rejects invalid dates, times, and explicit offsets', () => {
  for (const invalid of ['2027-02-30T14:00', '2027-07-07T24:00', '2027-07-07T14:00:00Z']) {
    for (const field of ['departureDateTime', 'arrivalDateTime']) {
      const result = validateFlight.safeParse({ ...schedule, [field]: invalid });
      assert.equal(result.success, false);
      assert.ok(result.error.issues.some((issue) => issue.path[0] === field));
    }
  }
});

test('identifies a past departure even before arrival is entered', () => {
  const result = validateFlight.safeParse({
    ...schedule,
    departureDateTime: '2026-12-07T01:59:59',
    arrivalDateTime: '',
  });
  assert.equal(result.success, false);
  assert.ok(
    result.error.issues.some((issue) => issue.message === 'Departure time must be in the future.'),
  );
});

test('compares the two airport time zones and rejects an equal or earlier arrival', () => {
  assert.equal(validateFlight.safeParse(schedule).success, true);
  for (const time of ['11:59:59', '12:00:00']) {
    const result = validateFlight.safeParse({ ...schedule, arrivalDateTime: `2027-07-07T${time}` });
    assert.equal(result.success, false);
    assert.ok(
      result.error.issues.some((issue) => issue.message === 'Arrival must be after departure.'),
    );
  }
});

test('leaves skipped and repeated airport wall times to the backend', () => {
  for (const day of ['2027-03-28', '2027-10-31']) {
    const result = validateFlight.safeParse({
      ...schedule,
      departureDateTime: `${day}T08:00`,
      arrivalDateTime: `${day}T01:30`,
    });
    assert.equal(result.success, true);
    assert.equal(result.data.arrivalDateTime, `${day}T01:30:00`);
  }
});

test('accepts all four backend cabin classes and excludes any already configured class', () => {
  assert.deepEqual(cabinClasses, ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']);
  for (const cabinClass of cabinClasses) {
    assert.equal(cabinSetupSchema().safeParse({ ...cabin, cabinClass }).success, true);
    assert.equal(cabinSetupSchema([cabinClass]).safeParse({ ...cabin, cabinClass }).success, false);
  }
  assert.equal(cabinSetupSchema().safeParse({ ...cabin, cabinClass: '' }).success, false);
});

test('matches the backend cabin limits for capacity, fare, bag count, and weight', () => {
  const invalid = {
    seatCount: ['0', '1.5', String(Number.MAX_SAFE_INTEGER + 1)],
    price: ['0', '0.001', '15.999', 'Infinity'],
    freeBaggageCount: ['-1', '1.5', ''],
    maxBagWeightKg: ['-1', 'Infinity', ''],
  };
  for (const [field, values] of Object.entries(invalid)) {
    for (const value of values) {
      const result = cabinSetupSchema().safeParse({ ...cabin, [field]: value });
      assert.equal(result.success, false);
      assert.ok(result.error.issues.some((issue) => issue.path[0] === field));
    }
  }
  const smallestCabin = {
    ...cabin,
    seatCount: '1',
    price: '0.01',
    freeBaggageCount: '0',
    maxBagWeightKg: '0',
  };
  assert.equal(cabinSetupSchema().safeParse(smallestCabin).success, true);
});

test('sends numeric cabin fields and patches only values that changed', () => {
  const numbers = cabinSetupValues(cabinSetupSchema().parse(cabin));
  assert.deepEqual(numbers, {
    seatCount: 120,
    price: 145.5,
    freeBaggageCount: 1,
    maxBagWeightKg: 23,
  });
  assert.deepEqual(
    cabinSetupPatch(numbers, { ...numbers, price: 199, seatCount: 110, cabinClass: 'FIRST' }),
    {
      seatCount: 110,
      price: 199,
    },
  );
  assert.deepEqual(cabinSetupPatch(numbers, numbers), {});
});
