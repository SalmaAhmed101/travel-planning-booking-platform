import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  airlineCreateRequest,
  airlineCreateSchema,
  createdAirlineSchema,
  logoSelectionError,
} from './airline-create-form.ts';

test('requires both name and code after trimming', () => {
  const result = airlineCreateSchema.safeParse({ name: '  ', code: '' });
  assert.equal(result.success, false);
  assert.deepEqual(
    result.error.issues.map((issue) => issue.path[0]),
    ['name', 'code'],
  );
});

test('trims the fields and accepts a code according to the API validation', () => {
  assert.deepEqual(
    airlineCreateSchema.parse({ name: '  Atlas Demo Airways  ', code: '  Demo-code  ' }),
    { name: 'Atlas Demo Airways', code: 'Demo-code' },
  );
});

test('sends only the documented fields when no logo is selected', () => {
  assert.deepEqual(airlineCreateRequest({ name: 'Demo Airways', code: 'DEMO' }), {
    json: { name: 'Demo Airways', code: 'DEMO' },
  });
});

test('sends the original JPG and PNG files as the multipart logo field', async () => {
  for (const [name, type] of [
    ['logo.jpg', 'image/jpeg'],
    ['logo.png', 'image/png'],
  ]) {
    const logo = new File(['bytes'], name, { type });
    const request = airlineCreateRequest({ name: 'Demo Airways', code: 'DEMO' }, logo);
    assert.deepEqual([...request.body.keys()], ['name', 'code', 'logo']);
    assert.equal(request.body.get('name'), 'Demo Airways');
    assert.equal(request.body.get('code'), 'DEMO');
    assert.equal(request.body.get('logo').name, name);
    assert.equal(await request.body.get('logo').text(), 'bytes');
    assert.equal(request.body.get('logo').type, type);
  }
});

test('validates optional single-file JPG and PNG logos up to 5 MB', () => {
  const jpg = { type: 'image/jpeg', size: 5 * 1024 * 1024 };
  assert.equal(logoSelectionError([]), undefined);
  assert.equal(logoSelectionError([jpg]), undefined);
  assert.equal(logoSelectionError([{ type: 'image/png', size: 1024 }]), undefined);
  assert.equal(logoSelectionError([jpg, jpg]), 'Choose one logo.');
  assert.match(logoSelectionError([{ ...jpg, size: jpg.size + 1 }]), /5 MB/);
  assert.match(logoSelectionError([{ type: 'image/gif', size: 10 }]), /JPG or PNG/);
});

test('requires a saved profile before success and accepts a nullable logo', () => {
  const created = {
    id: '507f1f77bcf86cd799439011',
    name: 'Demo Airways',
    code: 'DEMO',
    logoUrl: null,
    isActive: true,
  };
  assert.deepEqual(createdAirlineSchema.parse(created), created);
  assert.equal(createdAirlineSchema.safeParse({ ...created, id: '' }).success, false);
  assert.equal(createdAirlineSchema.safeParse(null).success, false);
});
