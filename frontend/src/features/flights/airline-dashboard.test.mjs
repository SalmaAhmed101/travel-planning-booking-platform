import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const mockServer =
  'data:text/javascript,' +
  encodeURIComponent(`
  let handler;
  export function setResponse(next) { handler = next; }
  export function serverFetch(...args) { return handler(...args); }
`);
const apiModule = new URL('../../lib/api.ts', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/server-api') return nextResolve(mockServer, context);
    if (specifier === '@/lib/api') return nextResolve(apiModule.href, context);
    if (specifier === './auth-redirect') return nextResolve('./auth-redirect.ts', context);
    return nextResolve(specifier, context);
  },
});
const { loadDashboardAirline } = await import('./airline-dashboard-data.ts');
const { ApiError } = await import(apiModule.href);
const { setResponse } = await import(mockServer);
hooks.deregister();

const airline = {
  id: '6517565a201e4947dc8fa164',
  name: 'Demo airline',
  code: 'DA',
  logoUrl: null,
  isActive: true,
};
const assignment = { providerType: 'airline', providerId: airline.id };

test('uses the trusted assignment and sends the session to the airline profile API', async () => {
  setResponse((path, options) => {
    assert.equal(path, `/api/airlines/${airline.id}`);
    assert.deepEqual(options, { auth: true });
    return airline;
  });
  const result = await loadDashboardAirline({ ...assignment, airlineId: 'someone-elses-airline' });
  assert.deepEqual(result, { kind: 'success', airline });
});

test('preserves an inactive airline returned by the authorized API', async () => {
  const inactive = { ...airline, isActive: false };
  setResponse(() => inactive);
  assert.deepEqual(await loadDashboardAirline(assignment), { kind: 'success', airline: inactive });
});

test('requires a valid airline assignment before calling the profile API', async () => {
  setResponse(() => assert.fail('unassigned users must not request a provider profile'));
  for (const invalid of [
    { providerType: 'airline', providerId: null },
    { providerType: 'hotel', providerId: airline.id },
    { providerType: 'airline', providerId: '../unsafe' },
  ]) {
    assert.deepEqual(await loadDashboardAirline(invalid), { kind: 'unassigned' });
  }
});

for (const [status, kind] of [
  [401, 'unauthenticated'],
  [403, 'forbidden'],
  [404, 'missing'],
  [503, 'error'],
]) {
  test(`maps profile API status ${status} to ${kind}`, async () => {
    setResponse(() => {
      throw new ApiError(status, 'Profile request failed');
    });
    assert.deepEqual(await loadDashboardAirline(assignment), { kind });
  });
}

test('discards a mismatched airline profile', async () => {
  setResponse(() => ({ ...airline, id: '6517565a201e4947dc8fa165' }));
  assert.deepEqual(await loadDashboardAirline(assignment), { kind: 'error' });
});
