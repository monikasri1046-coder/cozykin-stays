import test from 'node:test';
import assert from 'node:assert/strict';
import { addStudents, parseStudents } from '../scripts/addDemoStudents.js';

const [asha, ravi] = parseStudents(
  'Asha|asha@example.test|9000000201; Ravi|ravi@example.test|9000000202'
);

function connection(matches) {
  const writes = [];
  return {
    writes,
    execute: async (sql, binds) => {
      if (sql.startsWith('SELECT')) return [matches[binds[0]] || []];
      writes.push([sql, binds]);
      return [[], 1];
    },
  };
}
const account = (role, account_status, student) => ({
  id: 'U1',
  role,
  account_status,
  normalized_email: student.email,
  normalized_mobile: student.mobile,
});

test('demo students free a super admin email before creating the student', async () => {
  const conn = connection({ [ravi.email]: [account('superadmin', 'Active', ravi)] });
  const result = await addStudents(conn, [asha, ravi], 'hash');
  assert.equal(result.adminMoved, true);
  assert.deepEqual(
    conn.writes.map(([sql]) => sql.split(' ').slice(0, 3).join(' ')),
    [
      'INSERT INTO users',
      'INSERT INTO user_preferences',
      'UPDATE users SET',
      'INSERT INTO users',
      'INSERT INTO user_preferences',
    ]
  );
  for (const [sql, binds] of conn.writes)
    assert.equal(new Set(sql.match(/:\d+/g)).size, binds.length);
});

test('demo students keep active accounts and refuse clashes', async () => {
  const active = connection({ [asha.email]: [account('user', 'Active', asha)] });
  await addStudents(active, [asha], 'hash');
  assert.equal(active.writes.length, 0);
  const manager = connection({ [asha.email]: [account('admin', 'Active', asha)] });
  await assert.rejects(addStudents(manager, [asha], 'hash'), /already uses/);
  assert.throws(() => parseStudents('Asha|bad|1'), /DEMO_STUDENTS/);
});

test('demo students can be reset with a chosen password and profile', async () => {
  const [student] = parseStudents('Asha|asha@example.test|9000000201|Female|Pune');
  const conn = connection({ [asha.email]: [account('user', 'Active', asha)] });
  const result = await addStudents(conn, [student], 'hash', true);
  assert.equal(result.accounts[0].result, 'Ready, demo password set');
  assert.equal(conn.writes.length, 3);
  for (const [sql, binds] of conn.writes)
    assert.equal(new Set(sql.match(/:\d+/g)).size, binds.length);
  assert.throws(() => parseStudents('Asha|asha@example.test|9000000201|girl'), /gender/);
});
