import fs from 'fs';
import { requirePassword } from '../config/oracleProfile.js';
import path from 'path';
import { fileURLToPath } from 'url';
import oracledb from 'oracledb';
import { hashPassword } from '../utils/password.js';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/environment.js';
import { normalizeEmail, normalizeIndianMobile } from '../utils/encryption.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function executeSqlStatements(connection, filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  // Strip SQL*Plus line comments and split by semicolon outside PL/SQL blocks
  const statements = raw
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/--.*$/gm, '').trim())
    .filter((s) => s && s.toUpperCase() !== 'COMMIT');

  for (const stmt of statements) {
    try {
      await connection.execute(stmt, [], { autoCommit: true });
    } catch (err) {
      // Ignore ORA-00955 (name is already used by an existing object) so re-runs are safe
      if (err.errorNum !== 955) {
        throw err;
      }
    }
  }
}

async function runMigrations() {
  requirePassword(env.oracle);
  if (env.oracle.clientLibDir) {
    oracledb.initOracleClient({ libDir: env.oracle.clientLibDir });
  }

  const connection = await oracledb.getConnection({
    user: env.oracle.user,
    password: env.oracle.password,
    connectString: env.oracle.connectString,
  });

  try {
    if (process.argv.includes('--identity-only')) {
      await executeSqlStatements(connection, path.join(__dirname, '006_verification_events.sql'));
      console.log('Verification events ready.');
      return;
    }
    if (process.argv.includes('--payments-only')) {
      await executeSqlStatements(connection, path.join(__dirname, '005_payment_events.sql'));
      console.log('Payment event and refund dispatch tables ready.');
      return;
    }
    if (process.argv.includes('--notifications-only')) {
      await executeSqlStatements(connection, path.join(__dirname, '004_notification_state.sql'));
      console.log('Recipient notification state ready.');
      return;
    }
    if (process.argv.includes('--workflows-only')) {
      await executeSqlStatements(connection, path.join(__dirname, '003_workflows.sql'));
      console.log('Contact and leave tables ready.');
      return;
    }
    console.log('Running Cozykin Stays Oracle schema migration...');
    await executeSqlStatements(connection, path.join(__dirname, '001_initial_schema_oracle.sql'));
    await executeSqlStatements(connection, path.join(__dirname, '003_workflows.sql'));
    await executeSqlStatements(connection, path.join(__dirname, '004_notification_state.sql'));
    await executeSqlStatements(connection, path.join(__dirname, '005_payment_events.sql'));
    await executeSqlStatements(connection, path.join(__dirname, '006_verification_events.sql'));
    const capacity = await connection.execute(
      "SELECT status, validated FROM user_constraints WHERE table_name='ROOMS' AND constraint_name='CK_ROOMS_CAPACITY'"
    );
    if (!capacity.rows.length) {
      await executeSqlStatements(connection, path.join(__dirname, '007_room_capacity.sql'));
    } else if (capacity.rows[0][0] !== 'ENABLED' || capacity.rows[0][1] !== 'VALIDATED') {
      throw Error('Check CK_ROOMS_CAPACITY before continuing. It must be enabled and validated.');
    }
    console.log('Oracle schema applied successfully.');

    // One-time environment-controlled Super Admin bootstrap
    if (
      env.superAdminBootstrap.email &&
      env.superAdminBootstrap.password &&
      env.superAdminBootstrap.mobile
    ) {
      const existing = await connection.execute(
        "SELECT u.id FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'superadmin' FETCH FIRST 1 ROWS ONLY"
      );
      if (existing.rows.length === 0) {
        const roleRes = await connection.execute("SELECT id FROM roles WHERE name = 'superadmin'");
        const superRoleId = roleRes.rows[0][0];
        const hash = await hashPassword(env.superAdminBootstrap.password);
        const normEmail = normalizeEmail(env.superAdminBootstrap.email);
        const normMobile = normalizeIndianMobile(env.superAdminBootstrap.mobile);

        await connection.execute(
          `INSERT INTO users
            (id, role_id, full_name, email, normalized_email, mobile, normalized_mobile, password_hash,
             email_verified, mobile_verified, verification_status, account_status)
           VALUES (:1, :2, :3, :4, :5, :6, :7, :8, 1, 1, 'Verified', 'Active')`,
          [
            `SA-${uuidv4().slice(0, 8).toUpperCase()}`,
            superRoleId,
            env.superAdminBootstrap.name,
            env.superAdminBootstrap.email.trim(),
            normEmail,
            env.superAdminBootstrap.mobile.trim(),
            normMobile,
            hash,
          ],
          { autoCommit: true }
        );
        console.log('Initial Super Admin provisioned from environment variables.');
      }
    }
  } finally {
    await connection.close();
  }
}

runMigrations().catch((err) => {
  console.error('Oracle migration failed:', err.message);
  process.exit(1);
});
