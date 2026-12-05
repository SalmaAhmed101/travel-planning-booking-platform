import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { loginHref } from '../../lib/auth-redirect.ts';

// Use the same Node test runner as search-query.test.mjs.
const localDateTimeUrl = new URL('../../components/ui/LocalDateTime.tsx', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === './search-query' ? './search-query.ts' : specifier, context);
  },
  load(url, context, nextLoad) {
    if (url !== localDateTimeUrl.href) return nextLoad(url, context);
    const { outputText } = ts.transpileModule(readFileSync(localDateTimeUrl, 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
const { formatLocal, LocalDateTime } = await import(localDateTimeUrl.href);
const { bookingQuery, cabinCanFit, isFlightId, isReturnFor, readDetailsSelection } =
  await import('./details-selection.ts');
hooks.deregister();

const flight = '6517565a201e4947dc8fa164';
const returnFlight = '6517565a201e4947dc8fa165';
const economy = { id: 'out-economy', cabinClass: 'ECONOMY', availableSeats: 2 };
const inboundEconomy = { id: 'in-economy', cabinClass: 'ECONOMY', availableSeats: 3 };

test('renders each airport’s local date across midnight independently of the host zone', () => {
  const oldZone = process.env.TZ;
  process.env.TZ = 'Pacific/Honolulu';
  try {
    const pattern = 'yyyy-MM-dd HH:mm';
    assert.equal(formatLocal('2027-07-01T20:45:00Z', 'Africa/Cairo', pattern), '2027-07-01 23:45');
    assert.equal(formatLocal('2027-07-02T02:30:00Z', 'Europe/London', pattern), '2027-07-02 03:30');
    assert.equal(
      formatLocal('2027-07-02T03:30:00+01:00', 'Africa/Cairo', pattern),
      '2027-07-02 05:30',
    );
  } finally {
    if (oldZone === undefined) delete process.env.TZ;
    else process.env.TZ = oldZone;
  }
});

test('handles both DST spring-forward and the repeated fall-back hour', () => {
  const pattern = 'HH:mm XXX';
  assert.equal(formatLocal('2027-03-14T06:59:00Z', 'America/New_York', pattern), '01:59 -05:00');
  assert.equal(formatLocal('2027-03-14T07:00:00Z', 'America/New_York', pattern), '03:00 -04:00');
  assert.equal(formatLocal('2027-11-07T05:30:00Z', 'America/New_York', pattern), '01:30 -04:00');
  assert.equal(formatLocal('2027-11-07T06:30:00Z', 'America/New_York', pattern), '01:30 -05:00');
});

test('renders semantic time markup and omits only the zone when withZone is false', () => {
  const props = { utc: '2027-07-02T02:30:00Z', zone: 'Europe/London' };
  assert.match(
    renderToStaticMarkup(React.createElement(LocalDateTime, props)),
    /<time dateTime="2027-07-02T02:30:00Z">Fri, 2 Jul 2027, 03:30 [^<]+<\/time>/i,
  );
  assert.match(
    renderToStaticMarkup(React.createElement(LocalDateTime, { ...props, withZone: false })),
    /03:30<\/time>/,
  );
});

test('shows an explicit fallback for malformed instants and missing or invalid airport zones', () => {
  for (const [utc, zone] of [
    ['2027-02-30T12:00:00Z', 'Africa/Cairo'],
    ['2027-07-01T12:00:00', 'Africa/Cairo'],
    ['2027-07-01T12:00:00Z', ''],
    ['2027-07-01T12:00:00Z', 'Wrong/City'],
    ['2027-07-01T12:00:00Z', '+02:00'],
  ]) {
    assert.equal(formatLocal(utc, zone), 'Time unavailable');
  }
  assert.equal(
    renderToStaticMarkup(React.createElement(LocalDateTime, { utc: 'bad', zone: '' })),
    '<span>Time unavailable</span>',
  );
});

test('accepts flight IDs only and retains intentionally incomplete round-trip selection', () => {
  assert.equal(isFlightId(flight), true);
  for (const invalid of ['', 'book', 'f'.repeat(25), '../search']) {
    assert.equal(isFlightId(invalid), false);
  }
  const selection = readDetailsSelection({ returnFlightId: ['bad', returnFlight] });
  assert.equal(selection.roundTrip, true);
  assert.equal(selection.returnFlightId, null);
});

test('uses API seat counts with the same seated passenger demand as search', () => {
  const selection = readDetailsSelection({ adults: '1', children: '1', infants: '1' });
  assert.equal(selection.seatDemand, 2);
  assert.equal(cabinCanFit(economy, selection.seatDemand), true);
  assert.equal(cabinCanFit({ ...economy, availableSeats: 1 }, selection.seatDemand), false);
  assert.ok(readDetailsSelection({ adults: '1', infants: '2' }).partyError);
  assert.ok(readDetailsSelection({ adults: ['1', '2'] }).partyError);
});

test('builds a one-way booking handoff with safe defaults', () => {
  const handoff = new URLSearchParams(bookingQuery(readDetailsSelection({}), flight, economy));
  assert.deepEqual(Object.fromEntries(handoff), {
    flightId: flight,
    cabinId: economy.id,
    cabin: 'ECONOMY',
    adults: '1',
    children: '0',
    infants: '0',
  });
});

test('keeps both legs, both cabin IDs and all traveler counts through the guest login handoff', () => {
  const selection = readDetailsSelection({
    returnFlightId: returnFlight,
    cabinId: economy.id,
    returnCabinId: inboundEconomy.id,
    cabin: 'ECONOMY',
    adults: '2',
    children: '1',
    infants: '1',
  });
  const handoff = bookingQuery(selection, flight, economy, {
    flightId: returnFlight,
    cabin: inboundEconomy,
  });
  const login = new URL(loginHref('/flights/book?' + handoff), 'http://localhost');
  assert.equal(login.pathname, '/login');
  const booking = new URL(login.searchParams.get('next'), login.origin);
  assert.equal(booking.pathname, '/flights/book');
  assert.deepEqual(Object.fromEntries(booking.searchParams), {
    flightId: flight,
    cabinId: economy.id,
    cabin: 'ECONOMY',
    returnFlightId: returnFlight,
    returnCabinId: inboundEconomy.id,
    adults: '2',
    children: '1',
    infants: '1',
  });
});

test('requires a same-airline reverse leg that departs after the outbound arrival in UTC', () => {
  const outbound = {
    airlineId: 'm3',
    departureAirport: { id: 'cai' },
    arrivalAirport: { id: 'lhr' },
    arrivalTime: '2027-07-02T02:30:00Z',
  };
  const inbound = {
    airlineId: 'm3',
    departureAirport: { id: 'lhr' },
    arrivalAirport: { id: 'cai' },
    departureTime: '2027-07-02T02:31:00Z',
  };
  assert.equal(isReturnFor(outbound, inbound), true);
  assert.equal(isReturnFor(outbound, { ...inbound, airlineId: 'other' }), false);
  assert.equal(isReturnFor(outbound, { ...inbound, departureTime: outbound.arrivalTime }), false);
  assert.equal(isReturnFor(outbound, { ...inbound, arrivalAirport: { id: 'dxB' } }), false);
});
