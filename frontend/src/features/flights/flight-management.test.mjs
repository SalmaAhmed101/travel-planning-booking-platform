import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === './search-query' ? './search-query.ts' : specifier, context);
  },
});
const { schedulePatch, cancelFlightBody, canManageFlight, flightStatusLabel } =
  await import('./flight-management-form.ts');
const { cabinSetupSchema, cabinSetupPatch } = await import('./flight-setup-form.ts');
hooks.deregister();

const schedule = {
  flightNumber: 'MS701',
  departureAirportId: '000000000000000000000001',
  arrivalAirportId: '000000000000000000000002',
  departureDateTime: '2027-07-07T14:00:00',
  arrivalDateTime: '2027-07-07T12:45:00',
};

test('a time-only save sends only the changed airport-local time', () => {
  assert.deepEqual(
    schedulePatch(schedule, { ...schedule, departureDateTime: '2027-07-07T14:15' }),
    { departureDateTime: '2027-07-07T14:15:00' },
  );
  assert.deepEqual(
    schedulePatch(schedule, { ...schedule, arrivalDateTime: '2027-07-07T13:30:15' }),
    { arrivalDateTime: '2027-07-07T13:30:15' },
  );
});

test('an airport change includes its local time even when the clock value is unchanged', () => {
  const arrivalAirportId = '000000000000000000000003';
  assert.deepEqual(schedulePatch(schedule, { ...schedule, arrivalAirportId }), {
    arrivalAirportId,
    arrivalDateTime: schedule.arrivalDateTime,
  });
});

test('unchanged values and protected fields produce no schedule patch', () => {
  assert.deepEqual(
    schedulePatch(schedule, {
      ...schedule,
      flightNumber: 'MS999',
      departureDateTime: '2027-07-07T14:00',
    }),
    {},
  );
});

test('only a verified scheduled status enables writes', () => {
  assert.equal(canManageFlight('SCHEDULED'), true);
  assert.equal(canManageFlight('SCHEDULED', true), false);
  assert.equal(canManageFlight('DEPARTED'), false);
  assert.equal(canManageFlight('CANCELLED'), false);
  assert.equal(flightStatusLabel.DEPARTED, 'Departed');
});

test('cancellation sends explicit confirmation and omits blank reasons', () => {
  assert.deepEqual(cancelFlightBody(' '), { confirm: true });
  assert.deepEqual(cancelFlightBody(' Test cancellation '), {
    confirm: true,
    reason: 'Test cancellation',
  });
});

test('a cabin with unreported capacity can be patched without sending a capacity', () => {
  const values = {
    cabinClass: 'ECONOMY',
    seatCount: '',
    price: '160',
    freeBaggageCount: '1',
    maxBagWeightKg: '23',
  };
  assert.equal(cabinSetupSchema([], true).safeParse(values).success, true);
  assert.equal(cabinSetupSchema().safeParse(values).success, false);
  assert.equal(cabinSetupSchema([], true).safeParse({ ...values, seatCount: '-1' }).success, false);
  assert.deepEqual(cabinSetupPatch({ price: 150 }, { price: 160, seatCount: undefined }), {
    price: 160,
  });
});
