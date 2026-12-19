// Explicit development check. Two connections need committed fixtures to see each other's locks.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { env } from '../config/environment.js';
import { getPool, closePool, setCustomPool } from '../config/database.js';
import { adminReviewBooking } from '../controllers/bookingController.js';
import { requestRefund } from '../controllers/paymentController.js';

if (env.nodeEnv !== 'development' || env.oracle.poolMax < 2)
  throw Error('Use a development schema with at least two connections.');
const prefix = 'RACE-' + randomUUID().slice(0, 18);
const room = prefix + '-ROOM',
  payment = prefix + '-PAY',
  admin = prefix + '-ADMIN';
const users = [prefix + '-U1', prefix + '-U2'];
const bookings = [prefix + '-B1', prefix + '-B2'];
const pool = await getPool();
const db = await pool.getConnection();
const other = await pool.getConnection();
const sql = (statement, binds = []) => db.execute(statement, binds, { autoCommit: false });
let committed = false;

async function race(operation) {
  // Both controllers enter their real transaction on distinct Oracle sessions.
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  const available = [db, other];
  setCustomPool({
    execute: (statement, binds) => db.execute(statement, binds, { autoCommit: true }),
    async getConnection() {
      const conn = available.pop();
      if (!available.length) release();
      await ready;
      return {
        execute: (statement, binds) => conn.execute(statement, binds, { autoCommit: false }),
        commit: () => conn.commit(),
        rollback: () => conn.rollback(),
      };
    },
  });
  const res = { status: () => res, json: (value) => value };
  const results = await Promise.allSettled([operation(0, res), operation(1, res)]);
  setCustomPool(null);
  const failures = results.filter((r) => r.status === 'rejected');
  for (const r of failures) if (r.reason.statusCode !== 409) throw r.reason;
  assert.equal(failures.length, 1, 'Exactly one competing write should return 409');
}

try {
  console.log('Isolated test run', prefix);
  for (const id of [...users, admin]) {
    const mail = id.toLowerCase() + '@example.test';
    const phone = 'test' + randomUUID().slice(0, 10);
    await sql(
      `INSERT INTO users (id,role_id,full_name,email,normalized_email,mobile,normalized_mobile,password_hash,account_status,gender)
      VALUES (:1,(SELECT id FROM roles WHERE name=:2),'Concurrency test',:3,:4,:5,:6,'disabled','Suspended','Female')`,
      [id, id === admin ? 'admin' : 'user', mail, mail, phone, phone]
    );
  }
  await sql(
    `INSERT INTO rooms (id,room_number,room_name,location,address,monthly_rent,security_deposit,room_type,total_beds,available_beds)
    VALUES (:1,:2,'Concurrency test','Test','Test',8000,0,'Single',1,1)`,
    [room, room]
  );
  for (const [i, id] of bookings.entries()) {
    await sql(
      `INSERT INTO bookings (id,user_id,room_id,joining_date,stay_duration_months,monthly_rent,security_deposit,status)
      VALUES (:1,:2,:3,TRUNC(SYSDATE),1,8000,0,'Pending')`,
      [id, users[i], room]
    );
  }
  await sql(
    "INSERT INTO payments (id,user_id,payment_purpose,amount,status) VALUES (:1,:2,'MonthlyRent',100,'Paid')",
    [payment, users[0]]
  );
  await db.commit();
  committed = true;
  await race((i, res) =>
    adminReviewBooking(
      { user: { id: admin }, params: { bookingId: bookings[i] }, body: { decision: 'Approved' } },
      res
    )
  );
  assert.equal(
    (await sql("SELECT id FROM bookings WHERE room_id=:1 AND status='Confirmed'", [room])).rows
      .length,
    1
  );
  assert.equal(
    (await other.execute('SELECT available_beds FROM rooms WHERE id=:1', [room])).rows[0]
      .AVAILABLE_BEDS,
    0
  );
  await race((i, res) =>
    requestRefund(
      { user: { id: users[0] }, body: { paymentId: payment, amount: 75, reason: 'Test ' + i } },
      res
    )
  );
  assert.equal(
    (await other.execute('SELECT SUM(amount) AS total FROM refunds WHERE payment_id=:1', [payment]))
      .rows[0].TOTAL,
    75
  );
  console.log('One booking confirmed, one refund reserved. Both competitors received 409.');
} finally {
  try {
    await other.rollback();
    await db.rollback();
    if (committed) {
      await sql('DELETE FROM refunds WHERE payment_id=:1', [payment]);
      await sql('DELETE FROM payments WHERE id=:1', [payment]);
      await sql('DELETE FROM notifications WHERE user_id IN (:1,:2)', users);
      await sql('DELETE FROM admin_actions WHERE admin_id=:1', [admin]);
      await sql('DELETE FROM bookings WHERE id IN (:1,:2)', bookings);
      await sql('DELETE FROM rooms WHERE id=:1', [room]);
      await sql('DELETE FROM users WHERE id IN (:1,:2,:3)', [...users, admin]);
      await db.commit();
      assert.equal(
        (await other.execute('SELECT id FROM users WHERE id IN (:1,:2,:3)', [...users, admin])).rows
          .length,
        0
      );
      console.log('Run-specific fixtures removed.');
    }
  } finally {
    await other.close();
    await db.close();
    await closePool();
  }
}
