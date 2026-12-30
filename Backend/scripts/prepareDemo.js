import { closePool, query, withTransaction } from '../config/database.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { normalizeEmail } from '../utils/encryption.js';

const testRooms = [
  ['TEST-FREE', 'Free Test Room', 0, 'Free room for testing. No deposit, so approval confirms it.'],
  ['TEST-ONE', 'One Rupee Test Room', 1, 'One rupee room for testing the online deposit.'],
];

async function repairSuperAdmin() {
  const { SUPER_ADMIN_EMAIL: email, SUPER_ADMIN_PASSWORD: password } = process.env;
  if (!email || !password) throw Error('Super admin details are missing in Backend/.env.setup.');
  const admins = await query(
    `SELECT u.id, u.email, u.normalized_email, u.password_hash, u.account_status, u.failed_login_attempts,
       CASE WHEN u.lockout_until > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS locked
     FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'superadmin'`
  );
  if (admins.length !== 1) throw Error('Expected one super admin, found ' + admins.length + '.');
  const [admin] = admins;
  const matched = await verifyPassword(password, admin.password_hash);
  console.log('Super admin before the repair:', {
    email: admin.email,
    emailMatchesSetupFile: admin.normalized_email === normalizeEmail(email),
    passwordMatchesSetupFile: matched,
    status: admin.account_status,
    failedAttempts: admin.failed_login_attempts,
    locked: Boolean(admin.locked),
  });
  const hash = matched ? admin.password_hash : await hashPassword(password);
  await withTransaction((conn) =>
    conn.execute(
      `UPDATE users SET password_hash = :1, account_status = 'Active', email_verified = 1,
         mobile_verified = 1, failed_login_attempts = 0, lockout_until = NULL WHERE id = :2`,
      [hash, admin.id]
    )
  );
}

async function addTestRooms() {
  await withTransaction(async (conn) => {
    for (const [id, name, price, description] of testRooms) {
      const [, added] = await conn.execute(
        `INSERT INTO rooms (id, room_number, room_name, location, address, monthly_rent, security_deposit,
           room_type, total_beds, available_beds, ac_available, description)
         SELECT :1, :2, :3, 'Bengaluru', '1 Test Lane', :4, :5, 'Shared', 5, 5, 1, :6 FROM dual
         WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE id = :7)`,
        [id, id, name, price, price, description, id]
      );
      console.log(name + ': ' + (added ? 'added' : 'already there'));
    }
  });
}

// Signs in through the running site on this laptop only.
async function checkLogin() {
  const base = 'http://localhost:' + (process.env.PORT || 5080) + '/api/auth/';
  const response = await fetch(base + 'login', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Origin: process.env.FRONTEND_URL },
    body: JSON.stringify({
      identifier: process.env.SUPER_ADMIN_EMAIL,
      password: process.env.SUPER_ADMIN_PASSWORD,
      deviceName: 'Demo check',
    }),
  });
  const body = await response.json();
  console.log('Sign-in test:', response.status, body.message, body.data?.user?.role || '');
}

try {
  await repairSuperAdmin();
  await addTestRooms();
  await checkLogin();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
