import assert from 'node:assert/strict';
import test from 'node:test';
import {
  airlineLogoSelectionError,
  airlineProfilePatch,
  airlineProfileSchema,
  MAX_AIRLINE_LOGO_BYTES,
} from './airline-profile-form.ts';

const profile = { name: 'Example Air', code: 'eX' };

test('requires names and codes, trims both, and preserves valid code spelling', () => {
  assert.deepEqual(airlineProfileSchema.parse({ name: ' New Air ', code: ' mixed-code 14 ' }), {
    name: 'New Air',
    code: 'mixed-code 14',
  });
  const invalid = airlineProfileSchema.safeParse({ name: '  ', code: '' });
  assert.equal(invalid.success, false);
  assert.deepEqual(
    invalid.error.issues.map((issue) => issue.path[0]),
    ['name', 'code'],
  );
});

test('sends only the changed name or code in a text update', () => {
  assert.deepEqual(airlineProfilePatch(profile, { ...profile, name: ' New Name ' }), {
    json: { name: 'New Name' },
  });
  assert.deepEqual(airlineProfilePatch(profile, { ...profile, code: ' xz-9 ', isActive: false }), {
    json: { code: 'xz-9' },
  });
  assert.equal(airlineProfilePatch(profile, { name: ' Example Air ', code: 'eX' }), null);
});

for (const [type, filename] of [
  ['image/jpeg', 'logo.jpg'],
  ['image/png', 'logo.png'],
]) {
  test(`accepts a single ${filename} and sends it in the logo multipart field`, () => {
    const logo = new File(['test bytes'], filename, { type });
    assert.equal(airlineLogoSelectionError([logo]), undefined);
    const logoOnly = airlineProfilePatch(profile, profile, logo).body;
    assert.deepEqual([...logoOnly.keys()], ['logo']);
    assert.equal(logoOnly.get('logo').name, filename);
    const change = airlineProfilePatch(profile, { ...profile, name: 'New Air' }, logo).body;
    assert.deepEqual([...change.keys()], ['name', 'logo']);
    assert.equal(change.get('name'), 'New Air');
    assert.equal(change.get('logo').type, type);
  });
}

test('rejects unsupported formats, files over the limit, and multiple logos', () => {
  const logo = { type: 'image/png', size: MAX_AIRLINE_LOGO_BYTES };
  assert.equal(airlineLogoSelectionError([logo]), undefined);
  assert.match(airlineLogoSelectionError([{ ...logo, size: MAX_AIRLINE_LOGO_BYTES + 1 }]), /5 MB/);
  assert.match(airlineLogoSelectionError([{ ...logo, type: 'image/gif' }]), /JPG or PNG/);
  assert.match(airlineLogoSelectionError([logo, logo]), /one logo/);
  assert.equal(airlineLogoSelectionError([]), undefined);
});
