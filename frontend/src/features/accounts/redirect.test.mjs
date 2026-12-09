// Owner: M2 (Req: ACC-04, ACC-07a, ACC-10). Run: node --test src/features/accounts/redirect.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const { safeNext, postLoginDestination, withNext } = await import('./redirect.ts');

test('safeNext keeps same-site paths with their query', () => {
  assert.equal(safeNext('/bookings'), '/bookings');
  assert.equal(safeNext('/flights/book?flightId=1&adults=2'), '/flights/book?flightId=1&adults=2');
  assert.equal(safeNext(encodeURIComponent('/blog/abc#comments')), '/blog/abc#comments');
});

test('safeNext rejects open redirects and auth pages', () => {
  for (const bad of [null, undefined, '', 'https://evil.com', '//evil.com', '/\\evil.com', 'evil', '/login', '/login?next=/x', '/register', '%E0%A4%A']) {
    assert.equal(safeNext(bad), null, String(bad));
  }
});

test('postLoginDestination: temporary password first (ACC-07a / ACC-13)', () => {
  assert.equal(postLoginDestination({ next: '/admin', homePath: '/admin', mustChangePassword: true }), '/change-password?forced=1&next=%2Fadmin');
  assert.equal(postLoginDestination({ next: null, homePath: '/moderator/hotel', mustChangePassword: true }), '/change-password?forced=1');
});

test('postLoginDestination: back to the restricted action, else role home (ACC-10, ACC-04)', () => {
  assert.equal(postLoginDestination({ next: '/blog/1', homePath: '/' }), '/blog/1');
  assert.equal(postLoginDestination({ next: null, homePath: '/moderator/airline' }), '/moderator/airline');
  assert.equal(postLoginDestination({ next: '//evil.com', homePath: '/admin' }), '/admin');
  assert.equal(postLoginDestination({ next: null, homePath: null }), '/');
});

test('withNext keeps ?next= between login and register', () => {
  assert.equal(withNext('/register', '/bookings'), '/register?next=%2Fbookings');
  assert.equal(withNext('/login', null), '/login');
  assert.equal(withNext('/login', 'https://evil.com'), '/login');
});
