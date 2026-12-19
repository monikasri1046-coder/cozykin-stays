import test from 'node:test';
import assert from 'node:assert/strict';
import { requirePair, requireRoom } from '../services/eligibility.js';
import { privateContacts } from '../utils/contactAccess.js';
const conn = (...genders) => ({ execute: async () => [genders.map((gender) => ({ gender }))] });
test('pair requires two matching declared genders', async () => {
  for (const gender of ['Male', 'Female', 'Other'])
    await requirePair(conn(gender, gender), 'a', 'b');
  for (const pair of [
    ['Male', 'Female'],
    [null, null],
    ['Prefer not to say', 'Prefer not to say'],
    ['Female'],
  ])
    await assert.rejects(requirePair(conn(...pair), 'a', 'b'), { statusCode: 403 });
});
test('room lookup fails closed', async () => {
  await assert.rejects(requireRoom(conn(), 'a', 'r'), { statusCode: 409 });
  await requireRoom(conn('Female'), 'a', 'r');
});
test('phone visibility requires explicit staff access', () => {
  const rows = [{ id: 1, mobile: 'test', phone: 'test', normalized_mobile: 'test' }];
  for (const user of [
    null,
    { role: 'user', adminPermissions: ['*'] },
    { role: 'admin', adminPermissions: [] },
    { role: 'admin', adminPermissions: ['users'] },
  ])
    assert.deepEqual(privateContacts(user, rows), [{ id: 1 }]);
  for (const user of [
    { role: 'superadmin' },
    { role: 'admin', adminPermissions: ['phones'] },
    { role: 'admin', adminPermissions: ['*'] },
  ])
    assert.deepEqual(privateContacts(user, rows), rows);
});
