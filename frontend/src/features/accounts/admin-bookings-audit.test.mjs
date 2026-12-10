// Owner: M2 (Req: ACC-17, GEN-07). Run: node --test src/features/accounts/admin-bookings-audit.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const { parseBookingFilters, bookingsQuery, dateRangeError, bookingSummary, isoDateOrEmpty, statusLabel } =
  await import('./admin-bookings.ts');
const { parseAuditFilters, filterAuditLogs, actionLabel, actionTone, metadataNotes } =
  await import('./admin-audit.ts');

test('booking filters: valid values kept, others dropped', () => {
  assert.deepEqual(
    parseBookingFilters({ type: 'hotel', status: 'confirmed', from: '2026-12-01', to: '2026-12-31', page: '2' }),
    { type: 'HOTEL', status: 'CONFIRMED', from: '2026-12-01', to: '2026-12-31', page: 2 },
  );
  assert.deepEqual(
    parseBookingFilters({ type: 'train', status: 'PAID', from: '2026-02-30', to: 'tomorrow', page: 'x' }),
    { type: '', status: '', from: '', to: '', page: 1 },
  );
  assert.equal(isoDateOrEmpty('2028-02-29'), '2028-02-29');
  assert.equal(isoDateOrEmpty('2027-02-29'), '');
});

test('booking query and date range', () => {
  const f = { type: 'FLIGHT', status: '', from: '2026-12-01', to: '', page: 1 };
  assert.equal(bookingsQuery(f, { page: 3 }), '?type=FLIGHT&from=2026-12-01&page=3');
  assert.equal(dateRangeError({ from: '2027-01-02', to: '2027-01-01' }), 'The "from" date must not be after the "to" date.');
  assert.equal(dateRangeError({ from: '2027-01-01', to: '2027-01-01' }), null);
});

test('booking summary and status label', () => {
  assert.equal(
    bookingSummary({ flight: { from: 'CAI', to: 'LHR', flightNumber: 'MS900', passengers: 2 }, hotel: null }),
    'CAI → LHR · MS900 · 2 passengers',
  );
  assert.equal(bookingSummary({ flight: null, hotel: { nights: 1, rooms: 2 } }), '1 night · 2 rooms');
  assert.equal(statusLabel('PENDING_PAYMENT'), 'Pending payment');
});

const admin = { _id: 'a1', email: 'admin@test.local', fullName: 'Admin', role: 'ADMIN' };
const logs = [
  { _id: '1', performedBy: admin, action: 'ACCOUNT_SUSPENDED', targetEntity: 'User', targetId: 'u1', metadata: { role: 'REGISTERED_USER', reason: 'Spam links' }, createdAt: '2026-12-08T10:00:00.000Z' },
  { _id: '2', performedBy: admin, action: 'PROVIDER_DEACTIVATED', targetEntity: 'Hotel', targetId: 'h1', metadata: { providerName: 'Nile View', notified: 3 }, createdAt: '2026-12-09T09:00:00.000Z' },
  { _id: '3', performedBy: 'deleted-admin', action: 'DELETE_CONTENT', targetEntity: 'post', targetId: 'p1', metadata: {}, createdAt: '2026-12-07T23:59:59.000Z' },
];

test('audit filters and paging', () => {
  const base = parseAuditFilters({});
  assert.deepEqual(base, { search: '', action: '', from: '', to: '', page: 1 });
  assert.equal(parseAuditFilters({ action: 'x"<' }).action, '');

  let r = filterAuditLogs(logs, base);
  assert.deepEqual(r.items.map((e) => e._id), ['2', '1', '3']); // newest first
  assert.deepEqual(r.actions, ['ACCOUNT_SUSPENDED', 'DELETE_CONTENT', 'PROVIDER_DEACTIVATED']);

  r = filterAuditLogs(logs, { ...base, action: 'ACCOUNT_SUSPENDED' });
  assert.deepEqual(r.items.map((e) => e._id), ['1']);

  r = filterAuditLogs(logs, { ...base, search: 'nile' });
  assert.deepEqual(r.items.map((e) => e._id), ['2']);

  r = filterAuditLogs(logs, { ...base, from: '2026-12-08', to: '2026-12-08' });
  assert.deepEqual(r.items.map((e) => e._id), ['1']);

  const many = Array.from({ length: 23 }, (_, i) => ({ ...logs[0], _id: String(i), createdAt: new Date(Date.UTC(2026, 11, 1, i)).toISOString() }));
  r = filterAuditLogs(many, { ...base, page: 3 });
  assert.equal(r.items.length, 3);
  assert.equal(r.totalPages, 3);
  r = filterAuditLogs(many, { ...base, page: 99 });
  assert.equal(r.page, 3); // past the end: last page
});

test('audit labels, tones and notes', () => {
  assert.equal(actionLabel('PASSWORD_RESET'), 'Temporary password set');
  assert.equal(actionLabel('DELETE_CONTENT'), 'Delete content');
  assert.equal(actionTone('ACCOUNT_SUSPENDED'), 'danger');
  assert.equal(actionTone('PROVIDER_REACTIVATED'), 'success');
  assert.deepEqual(metadataNotes({ providerId: 'x', providerName: 'Nile View', notified: 3, extra: { a: 1 } }), [
    'Provider name: Nile View',
    'Notified: 3',
  ]);
  assert.deepEqual(metadataNotes({ role: 'AIRLINE_MODERATOR', reason: 'OK by me' }), [
    'Role: Airline moderator',
    'Reason: OK by me',
  ]);
});
