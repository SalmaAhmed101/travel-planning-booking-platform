import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import ts from 'typescript';

const sharedForms = new URL('../../lib/forms.ts', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/lib/')) {
      return nextResolve(
        new URL('../../lib/' + specifier.slice(6) + '.ts', import.meta.url).href,
        context,
      );
    }
    if (['./details-selection', './search-query', './auth-redirect', './api'].includes(specifier)) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url !== sharedForms.href) return nextLoad(url, context);
    const { outputText } = ts.transpileModule(readFileSync(sharedForms, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
const { readBookingSelection, prepareBookingSelection } = await import('./booking-selection.ts');
const { createPassengerSchema, extraBagsFor, passengerTypeOn, toBookingSubmission } =
  await import('./booking-form.ts');
const { applyBookingFieldErrors } = await import('./booking-errors.ts');
const { ApiError } = await import('../../lib/api.ts');
hooks.deregister();

const outId = '6517565a201e4947dc8fa161';
const backId = '6517565a201e4947dc8fa162';
const outCabin = '6517565a201e4947dc8fa163';
const backCabin = '6517565a201e4947dc8fa164';
const partyQuery = { adults: '1', children: '1', infants: '1' };
const roundTripQuery = {
  flightId: outId,
  cabinId: outCabin,
  cabin: 'ECONOMY',
  returnFlightId: backId,
  returnCabinId: backCabin,
  ...partyQuery,
};
const cairo = { id: 'cai' };
const london = { id: 'lhr' };
const cabin = { availableSeats: 2, cabinClass: 'ECONOMY', maxBagWeightKg: 23, currency: 'USD' };
const outbound = {
  id: outId,
  airlineId: 'airline',
  departureAirport: cairo,
  arrivalAirport: london,
  departureTime: '2027-07-01T20:45:00Z',
  arrivalTime: '2027-07-02T02:30:00Z',
  departureLocalDate: '2027-07-01',
  extraBaggagePolicy: { extraBagFee: 35, maxExtraBags: 2, currency: 'USD' },
  cabins: [{ ...cabin, id: outCabin }],
};
const inbound = {
  ...outbound,
  id: backId,
  departureAirport: london,
  arrivalAirport: cairo,
  departureTime: '2027-07-06T09:00:00Z',
  arrivalTime: '2027-07-06T14:10:00Z',
  departureLocalDate: '2027-07-06',
  cabins: [{ ...cabin, id: backCabin, maxBagWeightKg: 20 }],
};
function trip(raw = roundTripQuery, returnFlight = inbound) {
  return prepareBookingSelection(readBookingSelection(raw), outbound, returnFlight);
}
const travelers = ['1992-01-01', '2019-07-09', '2026-01-20'].map((dateOfBirth) => ({
  firstName: ' Fictional ',
  lastName: 'Traveler',
  passportNumber: 'DEMO-DOCUMENT',
  dateOfBirth,
  outboundBags: [],
  returnBags: [],
}));
const schema = createPassengerSchema(trip(), () => '2026-12-02');

test('reads booked flight and cabin IDs and keeps the exact traveler mix', () => {
  const selection = trip();
  assert.equal(selection.outbound.cabin.id, outCabin);
  assert.equal(selection.returnLeg.cabin.id, backCabin);
  assert.deepEqual(selection.passengerTypes, ['ADULT', 'CHILD', 'INFANT']);
});

test('rejects malformed IDs, incomplete return legs, and passenger input outside the search rules', () => {
  for (const patch of [
    { flightId: '../unsafe' },
    { cabinId: [outCabin, backCabin] },
    { returnCabinId: undefined },
    { returnFlightId: outId },
    { infants: '2' },
    { adults: '0' },
  ]) {
    assert.equal(readBookingSelection({ ...roundTripQuery, ...patch }), null);
  }
});

test('checks cabin availability on both legs and rejects a mixed cabin class or currency', () => {
  for (const patch of [{ availableSeats: 1 }, { cabinClass: 'BUSINESS' }, { currency: 'EUR' }]) {
    assert.equal(
      trip(roundTripQuery, { ...inbound, cabins: [{ ...inbound.cabins[0], ...patch }] }),
      null,
    );
  }
  assert.equal(trip(roundTripQuery, { ...inbound, airlineId: 'other' }), null);
});

test('matches the backend age cutoffs including leap-year birthdays', () => {
  assert.equal(passengerTypeOn('2024-02-29', '2026-02-27'), 'INFANT');
  assert.equal(passengerTypeOn('2024-02-29', '2026-02-28'), 'CHILD');
  assert.equal(passengerTypeOn('2015-07-01', '2027-06-30'), 'CHILD');
  assert.equal(passengerTypeOn('2015-07-01', '2027-07-01'), 'ADULT');
});

test('rejects a child turning 12 between legs and flags the date field', () => {
  const passengers = travelers.map((traveler, index) =>
    index === 1 ? { ...traveler, dateOfBirth: '2015-07-04' } : traveler,
  );
  const result = schema.safeParse({ passengers });
  assert.equal(result.success, false);
  assert.deepEqual(result.error.issues[0].path, ['passengers', 1, 'dateOfBirth']);
  assert.match(result.error.issues[0].message, /return departure date/);
});

test('requires a valid calendar birthday, passport or ID, name, and the original passenger count', () => {
  for (const patch of [
    { dateOfBirth: '2028-02-30' },
    { dateOfBirth: '2029-01-01' },
    { passportNumber: ' ' },
    { lastName: '' },
  ]) {
    const passengers = [{ ...travelers[0], ...patch }, ...travelers.slice(1)];
    assert.equal(schema.safeParse({ passengers }).success, false);
  }
  assert.equal(schema.safeParse({ passengers: travelers.slice(0, 2) }).success, false);
});

test('associates extra baggage with each leg and enforces that cabin’s count and weight rules', () => {
  assert.equal(extraBagsFor(trip().outbound).extraBagFee, 35);
  assert.equal(extraBagsFor(trip().returnLeg).maxWeightKg, 20);
  for (const patch of [
    { returnBags: [{ weightKg: '21' }] },
    { outboundBags: [{ weightKg: '-1' }] },
    { outboundBags: [{ weightKg: '12' }, { weightKg: '17' }, { weightKg: '5' }] },
  ]) {
    const passengers = [{ ...travelers[0], ...patch }, ...travelers.slice(1)];
    assert.equal(schema.safeParse({ passengers }).success, false);
  }
  const noPolicy = { ...outbound, extraBaggagePolicy: null };
  assert.equal(extraBagsFor({ flight: noPolicy, cabin: noPolicy.cabins[0] }), null);
});

test('submits only DTO fields, with explicit passengers and per-leg numeric bag weights', () => {
  const passengers = [
    {
      ...travelers[0],
      outboundBags: [{ weightKg: '20.5' }],
      returnBags: [{ weightKg: '18' }],
      privateNotes: 'not part of the request',
    },
    ...travelers.slice(1),
  ];
  const payload = toBookingSubmission(trip(), schema.parse({ passengers }));
  assert.deepEqual(payload.outbound, { flightId: outId, cabinId: outCabin });
  assert.deepEqual(payload.return, { flightId: backId, cabinId: backCabin });
  assert.deepEqual(payload.passengers[0], {
    firstName: 'Fictional',
    lastName: 'Traveler',
    passportNumber: 'DEMO-DOCUMENT',
    dateOfBirth: '1992-01-01',
    type: 'ADULT',
    outboundExtraBagWeightsKg: [20.5],
    returnExtraBagWeightsKg: [18],
  });
  assert.equal(payload.passengers[2].type, 'INFANT');
  assert.equal(Object.hasOwn(payload, 'totalAmount'), false);
});

test('omits return fields on one-way bookings', () => {
  const { returnFlightId, returnCabinId, ...raw } = roundTripQuery;
  assert.ok(returnFlightId && returnCabinId);
  const selection = trip(raw);
  const payload = toBookingSubmission(
    selection,
    createPassengerSchema(selection).parse({ passengers: travelers }),
  );
  assert.equal(Object.hasOwn(payload, 'return'), false);
  assert.equal(Object.hasOwn(payload.passengers[0], 'returnExtraBagWeightsKg'), false);
});

test('maps backend passenger validation errors to the right field and leg', () => {
  const fields = [];
  const form = {
    getValues: () => ({ passengers: travelers }),
    setError: (name) => fields.push(name),
  };
  assert.equal(
    applyBookingFieldErrors(
      form,
      new ApiError(400, 'Validation failed', undefined, [
        {
          property: 'passengers[1].passportNumber',
          constraints: { isNotEmpty: 'Document number is required' },
        },
      ]),
    ),
    true,
  );
  assert.equal(fields.at(-1), 'passengers.1.passportNumber');
  assert.equal(
    applyBookingFieldErrors(
      form,
      new ApiError(400, 'Passenger 2 exceeds the extra bag weight limit for the return cabin'),
    ),
    true,
  );
  assert.equal(fields.at(-1), 'passengers.1.returnBags');
  assert.equal(
    applyBookingFieldErrors(form, new ApiError(400, 'Passenger 3 has an invalid date of birth')),
    true,
  );
  assert.equal(fields.at(-1), 'passengers.2.dateOfBirth');
});
