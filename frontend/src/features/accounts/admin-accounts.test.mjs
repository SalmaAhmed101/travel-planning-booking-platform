// Owner: M2 (Req: ACC-14, ACC-07a). Run: node --test src/features/accounts/admin-accounts.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const {
  parseAccountFilters,
  accountsQuery,
  allowedActions,
  generateTemporaryPassword,
  PASSWORD_REGEX,
} = await import('./admin-accounts.ts');

test('parseAccountFilters keeps valid values and drops unknown ones', () => {
  assert.deepEqual(
    parseAccountFilters({ search: '  sara ', role: 'HOTEL_MODERATOR', status: 'SUSPENDED', page: '3' }),
    { search: 'sara', role: 'HOTEL_MODERATOR', status: 'SUSPENDED', page: 3 },
  );
  assert.deepEqual(
    parseAccountFilters({ role: 'ROOT', status: 'banned', page: '-2' }),
    { search: '', role: '', status: '', page: 1 },
  );
  assert.equal(parseAccountFilters({ page: 'abc' }).page, 1);
  assert.equal(parseAccountFilters({ search: ['a', 'b'] }).search, 'a');
});

test('accountsQuery leaves out empty values and page 1', () => {
  const f = { search: '', role: '', status: '', page: 1 };
  assert.equal(accountsQuery(f), '');
  assert.equal(
    accountsQuery({ ...f, search: 'a b', role: 'ADMIN' }, { page: 2 }),
    '?search=a+b&role=ADMIN&page=2',
  );
});

test('allowedActions mirrors the backend rules', () => {
  assert.deepEqual(allowedActions({ role: 'ADMIN', accountStatus: 'ACTIVE' }), {
    suspend: false, reactivate: false, resetPassword: false,
  });
  assert.deepEqual(allowedActions({ role: 'REGISTERED_USER', accountStatus: 'ACTIVE' }), {
    suspend: true, reactivate: false, resetPassword: true,
  });
  assert.deepEqual(allowedActions({ role: 'HOTEL_MODERATOR', accountStatus: 'SUSPENDED' }), {
    suspend: false, reactivate: true, resetPassword: true,
  });
  assert.deepEqual(allowedActions({ role: 'REGISTERED_USER', accountStatus: 'DEACTIVATED' }), {
    suspend: false, reactivate: false, resetPassword: false,
  });
});

test('generated temporary passwords always pass the password rule', () => {
  for (let i = 0; i < 500; i++) {
    const p = generateTemporaryPassword();
    assert.equal(p.length, 12);
    assert.match(p, PASSWORD_REGEX);
  }
  // even with a random source that always returns 0
  assert.match(generateTemporaryPassword(8, () => 0), PASSWORD_REGEX);
});
