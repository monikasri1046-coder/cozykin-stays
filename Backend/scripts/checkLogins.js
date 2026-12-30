import { closePool, query, withTransaction } from '../config/database.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { normalizeEmail } from '../utils/encryption.js';
import { parseStudents } from './addDemoStudents.js';

// Checks the demo accounts against Backend/.env.setup, repairs the students, then signs in to each.
const { SEED_PASSWORD, DEMO_STUDENT_PASSWORD, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD } =
  process.env;
const samples = ['manager', 'resident', 'student', 'applicant'].map(
  (name) => name + '@example.test'
);
const base = 'http://localhost:' + (process.env.PORT || 5080) + '/api/auth/login';

async function check(email, password, line, repair = false) {
  const [user] = await query(
    `SELECT id, password_hash, account_status, failed_login_attempts,
       CASE WHEN lockout_until > CURRENT_TIMESTAMP THEN 1 ELSE 0 END AS locked
     FROM users WHERE normalized_email = :1`,
    [normalizeEmail(email)]
  );
  if (!user) return { email, before: 'No account', signIn: '-', passwordLine: line };
  const matched = await verifyPassword(password, user.password_hash);
  const before = [
    matched ? 'password ok' : 'password differed',
    user.account_status,
    user.failed_login_attempts + ' failed',
    user.locked ? 'LOCKED' : 'not locked',
  ].join(', ');
  if (repair && (!matched || user.failed_login_attempts || user.locked)) {
    const hash = matched ? user.password_hash : await hashPassword(password);
    await withTransaction((conn) =>
      conn.execute(
        'UPDATE users SET password_hash = :1, failed_login_attempts = 0, lockout_until = NULL WHERE id = :2',
        [hash, user.id]
      )
    );
  }
  if (!matched && !repair) return { email, before, signIn: 'not tried', passwordLine: line };
  const response = await fetch(base, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Origin: process.env.FRONTEND_URL },
    body: JSON.stringify({ identifier: email, password, deviceName: 'Demo check' }),
  });
  const body = await response.json().catch(() => ({}));
  return { email, before, signIn: response.status + ' ' + body.message, passwordLine: line };
}

try {
  const list = [
    [SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, 'SUPER_ADMIN_PASSWORD'],
    ...samples.map((email) => [email, SEED_PASSWORD, 'SEED_PASSWORD']),
    ...parseStudents(process.env.DEMO_STUDENTS).map(({ email }) => [
      email,
      DEMO_STUDENT_PASSWORD || SEED_PASSWORD,
      DEMO_STUDENT_PASSWORD ? 'DEMO_STUDENT_PASSWORD' : 'SEED_PASSWORD',
      true,
    ]),
  ];
  const report = [];
  for (const item of list) report.push(await check(...item));
  for (const r of report)
    console.log(
      r.email +
        '\n   before: ' +
        r.before +
        '\n   sign-in: ' +
        r.signIn +
        ' (' +
        r.passwordLine +
        ')'
    );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
