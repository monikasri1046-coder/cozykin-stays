import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/environment.js';
import { normalizeEmail, normalizeIndianMobile } from '../utils/encryption.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
  const schemaPath = path.join(__dirname, '001_initial_schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    console.log('Running Cozykin Stays database migrations...');
    await connection.query(sql);
    console.log('Schema cozykin_stays applied successfully.');

    // One-time environment-controlled Super Admin bootstrap
    if (env.superAdminBootstrap.email && env.superAdminBootstrap.password && env.superAdminBootstrap.mobile) {
      const [existing] = await connection.query(
        'SELECT id FROM cozykin_stays.users WHERE role_id = 3 LIMIT 1'
      );
      if (existing.length === 0) {
        const hash = await bcrypt.hash(env.superAdminBootstrap.password, 12);
        const normEmail = normalizeEmail(env.superAdminBootstrap.email);
        const normMobile = normalizeIndianMobile(env.superAdminBootstrap.mobile);
        await connection.query(
          `INSERT INTO cozykin_stays.users
            (id, role_id, full_name, email, normalized_email, mobile, normalized_mobile, password_hash, email_verified, mobile_verified, verification_status, account_status)
           VALUES (?, 3, ?, ?, ?, ?, ?, ?, TRUE, TRUE, 'Verified', 'Active')`,
          [
            `SA-${uuidv4().slice(0, 8).toUpperCase()}`,
            env.superAdminBootstrap.name,
            env.superAdminBootstrap.email.trim(),
            normEmail,
            env.superAdminBootstrap.mobile.trim(),
            normMobile,
            hash,
          ]
        );
        console.log('Initial Super Admin provisioned from environment variables.');
      }
    }
  } finally {
    await connection.end();
  }
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
