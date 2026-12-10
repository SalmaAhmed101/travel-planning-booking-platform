// Owner: M2 (Req: ACC-15, ACC-13). Run: node --test src/features/accounts/admin-providers.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  parseProviderFilters,
  providersQuery,
  providerDetails,
  parseModeratorPrefill,
  newModeratorHref,
} = await import('./admin-providers.ts');

test('parseProviderFilters keeps valid values and drops unknown ones', () => {
  assert.deepEqual(
    parseProviderFilters({ search: ' nile ', type: 'airline', status: 'inactive', page: '2' }),
    { search: 'nile', type: 'airline', status: 'inactive', page: 2 },
  );
  assert.deepEqual(
    parseProviderFilters({ type: 'plane', status: 'banned', page: '0' }),
    { search: '', type: '', status: '', page: 1 },
  );
});

test('providersQuery leaves out empty values and page 1', () => {
  const f = { search: '', type: '', status: '', page: 1 };
  assert.equal(providersQuery(f), '');
  assert.equal(providersQuery({ ...f, type: 'hotel' }, { page: 3 }), '?type=hotel&page=3');
});

test('providerDetails describes hotels and airlines', () => {
  assert.equal(
    providerDetails({ type: 'hotel', city: 'cairo', countryCode: 'EG', starClass: 4, code: null }),
    'Cairo, EG · 4★',
  );
  assert.equal(
    providerDetails({ type: 'airline', code: 'MS', city: null, countryCode: null, starClass: null }),
    'Code MS',
  );
  assert.equal(
    providerDetails({ type: 'hotel', city: null, countryCode: null, starClass: null, code: null }),
    '',
  );
});

test('parseModeratorPrefill only accepts a real id', () => {
  assert.deepEqual(parseModeratorPrefill({}), { type: 'hotel', providerId: null, providerName: null });
  assert.deepEqual(
    parseModeratorPrefill({ type: 'airline', providerId: '6b1877bb78ea735bc842d016', providerName: 'Nile Air' }),
    { type: 'airline', providerId: '6b1877bb78ea735bc842d016', providerName: 'Nile Air' },
  );
  assert.equal(parseModeratorPrefill({ providerId: 'x"><script>', providerName: 'a' }).providerId, null);
});

test('newModeratorHref round-trips through parseModeratorPrefill', () => {
  const href = newModeratorHref({ id: '6b1877bb78ea735bc842d016', type: 'hotel', name: 'Nile & View' });
  const params = Object.fromEntries(new URL(href, 'http://x').searchParams);
  assert.deepEqual(parseModeratorPrefill(params), {
    type: 'hotel',
    providerId: '6b1877bb78ea735bc842d016',
    providerName: 'Nile & View',
  });
});
