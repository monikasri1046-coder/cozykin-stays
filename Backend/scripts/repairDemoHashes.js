import { randomBytes } from 'node:crypto';
import { env } from '../config/environment.js';
import { closePool, withTransaction } from '../config/database.js';
import { hashPassword } from '../utils/password.js';

// Numbered demo labels were never credentials. Keep password login unavailable
// until the account owner completes the normal verified recovery flow.
async function repair() {
  if (
    process.env.NODE_ENV !== 'development' ||
    !/^(localhost|127\.0\.0\.1):\d+\/[\w.-]+$/i.test(env.oracle.connectString)
  ) {
    throw Error('Local development only.');
  }
  const count = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      "SELECT id FROM users WHERE REGEXP_LIKE(password_hash, '^demo_hash_[0-9]{2}$', 'i') FOR UPDATE NOWAIT"
    );
    for (const row of rows) {
      const hash = await hashPassword(randomBytes(32).toString('hex'));
      await conn.execute('UPDATE users SET password_hash=:1 WHERE id=:2', [hash, row.id]);
    }
    return rows.length;
  });
  console.log('Demo placeholders replaced:', count);
}

repair()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(closePool);
