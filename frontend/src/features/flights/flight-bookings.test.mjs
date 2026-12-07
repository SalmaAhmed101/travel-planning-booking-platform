import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/api')
      return next(new URL('../../lib/api.ts', import.meta.url).href, context);
    if (specifier === './auth-redirect') return next('./auth-redirect.ts', context);
    return next(specifier, context);
  },
});
const { readFlightBookingsPage, flightBookingsPageHref } = await import('./flight-bookings.ts');
const { passengerCsvFilename, fetchPassengerCsv } = await import('./passenger-csv.ts');
hooks.deregister();

const flightId = '507f1f77bcf86cd799439011';
const exportPath = `/api/flights/${flightId}/passengers/export`;
const bookingsPath = `/moderator/airline/flights/${flightId}/bookings`;
const suppliedFilename = `flight-${flightId}-passengers.csv`;
const csvBytes = new TextEncoder().encode(
  '\uFEFFbookingReference,status,cabinClass,firstName,lastName,seatNumber\r\nREF,CONFIRMED,ECONOMY,Demo,Traveler,ECONOMY-1\r\n',
);

function csvResponse() {
  return new Response(csvBytes, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${suppliedFilename}"`,
    },
  });
}

test('uses the supported page and defaults safely for invalid or repeated page inputs', () => {
  assert.equal(readFlightBookingsPage('2'), 2);
  for (const value of [
    undefined,
    '',
    '0',
    '-2',
    '2.3',
    '1e3',
    '1&status=CONFIRMED',
    ['1', '2'],
    String(Number.MAX_SAFE_INTEGER),
  ]) {
    assert.equal(readFlightBookingsPage(value), 1);
  }
  assert.equal(flightBookingsPageHref(bookingsPath, 1), bookingsPath);
  assert.equal(flightBookingsPageHref(bookingsPath, 2), `${bookingsPath}?page=2`);
});

test('uses the server attachment name and falls back for missing or invalid filenames', () => {
  assert.equal(
    passengerCsvFilename('attachment; filename="passenger-list.csv"', flightId),
    'passenger-list.csv',
  );
  assert.equal(
    passengerCsvFilename('attachment; filename=passengers.csv', flightId),
    'passengers.csv',
  );
  for (const value of [
    null,
    'attachment',
    'attachment; filename="../flight.csv"',
    'attachment; filename="passengers.html"',
  ]) {
    assert.equal(passengerCsvFilename(value, flightId), suppliedFilename);
  }
});

test('preserves the server CSV bytes, filename and media type', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => csvResponse());
  const { filename, blob } = await fetchPassengerCsv(flightId);
  assert.equal(filename, suppliedFilename);
  assert.equal(blob.type, 'text/csv;charset=utf-8');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), csvBytes);
  assert.equal(request.mock.calls[0].arguments[0], exportPath);
  assert.equal(request.mock.calls[0].arguments[1].credentials, 'include');
});

test('rejects an HTML success response rather than downloading it as CSV', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response('<html></html>', {
        headers: { 'content-type': 'text/html' },
      }),
  );
  await assert.rejects(fetchPassengerCsv(flightId), /unexpected export format/);
});

test('rejects forbidden or missing exports without echoing private error content', async (t) => {
  const respond = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('private content', { status: 403 }),
  );
  await assert.rejects(fetchPassengerCsv(flightId), {
    status: 403,
    message: 'The passenger export is unavailable for this account or flight.',
  });
  respond.mock.mockImplementation(async () => new Response('private content', { status: 404 }));
  await assert.rejects(fetchPassengerCsv(flightId), { status: 404 });
  assert.equal(respond.mock.callCount(), 2);
});

test('refreshes once on 401 and retries the same export', async (t) => {
  const responses = [
    new Response(null, { status: 401 }),
    new Response(null, { status: 200 }),
    csvResponse(),
  ];
  const request = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  assert.equal((await fetchPassengerCsv(flightId)).filename, suppliedFilename);
  assert.deepEqual(
    request.mock.calls.map(({ arguments: args }) => args[0]),
    [exportPath, '/api/auth/refresh', exportPath],
  );
});

test('returns 401 after a failed refresh without retrying the export', async (t) => {
  const request = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 401 }),
  );
  await assert.rejects(fetchPassengerCsv(flightId), { status: 401 });
  assert.equal(request.mock.callCount(), 2);
});
