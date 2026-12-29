import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { closePool, withTransaction } from '../config/database.js';
import { normalizeEmail, normalizeIndianMobile } from '../utils/encryption.js';
import { hashPassword } from '../utils/password.js';

// Each email and mobile belongs to one account, so a super admin using a student's details moves here.
const ADMIN_EMAIL = 'superadmin@example.test';
const ADMIN_MOBILE = '9000000100';

// Format: Name|email|mobile|gender|city, with ; between students. Gender and city are optional.
// The list stays in the private .env.setup file.
export function parseStudents(text = '') {
  const students = text
    .split(';')
    .filter((row) => row.trim())
    .map((row) => {
      const [name, email, mobile, gender, city] = row.split('|').map((part) => part?.trim());
      if (!name || !/^\S+@\S+\.\S+$/.test(email || '') || !/^[6-9]\d{9}$/.test(mobile || ''))
        throw Error('DEMO_STUDENTS needs Name|email|10-digit mobile for each student.');
      if (gender && !['Male', 'Female', 'Other', 'Prefer not to say'].includes(gender))
        throw Error('Use Male, Female, Other or Prefer not to say as the gender of ' + name + '.');
      return { name, email, mobile, gender, city };
    });
  if (!students.length) throw Error('Add DEMO_STUDENTS to Backend/.env.setup first.');
  return students;
}

async function fillProfile(conn, id, { gender, city }) {
  if (!gender && !city) return;
  await conn.execute(
    `UPDATE users SET gender = COALESCE(:1, gender), city = COALESCE(:2, city),
     preferred_location = COALESCE(:3, preferred_location),
     occupation_details = COALESCE(occupation_details, 'College student') WHERE id = :4`,
    [gender || null, city || null, city || null, id]
  );
  await conn.execute(
    `UPDATE user_preferences SET min_budget = 6000, max_budget = 13000,
     preferred_location = COALESCE(:1, preferred_location) WHERE user_id = :2`,
    [city || null, id]
  );
}

// With resetPassword, listed students get the demo password even when their account already exists.
export async function addStudents(conn, students, passwordHash, resetPassword = false) {
  const result = { adminMoved: false, accounts: [] };
  for (const [i, student] of students.entries()) {
    const { name, email, mobile } = student;
    const normEmail = normalizeEmail(email);
    const normMobile = normalizeIndianMobile(mobile);
    const [matches] = await conn.execute(
      `SELECT u.id, u.account_status, u.normalized_email, u.normalized_mobile, r.name AS role
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.normalized_email = :1 OR u.normalized_mobile = :2`,
      [normEmail, normMobile]
    );
    for (const admin of matches.filter((u) => u.role === 'superadmin')) {
      await conn.execute(
        'UPDATE users SET email = :1, normalized_email = :2, mobile = :3, normalized_mobile = :4 WHERE id = :5',
        [ADMIN_EMAIL, ADMIN_EMAIL, ADMIN_MOBILE, ADMIN_MOBILE, admin.id]
      );
      result.adminMoved = true;
    }
    const others = matches.filter((u) => u.role !== 'superadmin');
    const [found] = others;
    if (
      others.length > 1 ||
      (found &&
        (found.role !== 'user' ||
          found.normalized_email !== normEmail ||
          found.normalized_mobile !== normMobile))
    )
      throw Error('Another account already uses the email or mobile of ' + name + '.');
    if (found && !resetPassword && found.account_status !== 'PendingVerification') {
      result.accounts.push({ name, email, result: 'Already existed, password unchanged' });
      continue;
    }
    if (found) {
      await conn.execute(
        `UPDATE users SET password_hash = :1, email_verified = 1, mobile_verified = 1,
         verification_status = 'Verified', account_status = 'Active',
         failed_login_attempts = 0, lockout_until = NULL WHERE id = :2`,
        [passwordHash, found.id]
      );
      await fillProfile(conn, found.id, student);
      result.accounts.push({ name, email, result: 'Ready, demo password set' });
      continue;
    }
    const id = 'DEMO-STUDENT-' + (i + 1);
    await conn.execute(
      `INSERT INTO users (id, role_id, full_name, email, normalized_email, mobile, normalized_mobile,
         password_hash, user_category, email_verified, mobile_verified, verification_status, account_status)
       VALUES (:1, (SELECT id FROM roles WHERE name = 'user'), :2, :3, :4, :5, :6, :7, 'Student', 1, 1, 'Verified', 'Active')`,
      [id, name, email, normEmail, mobile, normMobile, passwordHash]
    );
    await conn.execute('INSERT INTO user_preferences (user_id) VALUES (:1)', [id]);
    await fillProfile(conn, id, student);
    result.accounts.push({ name, email, result: 'Created' });
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const students = parseStudents(process.env.DEMO_STUDENTS);
    const own = process.env.DEMO_STUDENT_PASSWORD;
    const password = own || process.env.SEED_PASSWORD;
    if (!password) throw Error('Add DEMO_STUDENT_PASSWORD to Backend/.env.setup first.');
    const hash = await hashPassword(password);
    const result = await withTransaction((conn) => addStudents(conn, students, hash, Boolean(own)));
    if (result.adminMoved) {
      // Keep the setup file in step, so running the database setup again finds the same super admin.
      const file = new URL('../.env.setup', import.meta.url);
      const text = readFileSync(file, 'utf8')
        .replace(/^SUPER_ADMIN_EMAIL=[^\r\n]*/m, 'SUPER_ADMIN_EMAIL=' + ADMIN_EMAIL)
        .replace(/^SUPER_ADMIN_MOBILE=[^\r\n]*/m, 'SUPER_ADMIN_MOBILE=' + ADMIN_MOBILE);
      writeFileSync(file, text);
      console.log('Super admin now signs in with ' + ADMIN_EMAIL + ' and the same password.');
    }
    console.table(result.accounts);
  } catch (error) {
    console.error('No accounts changed.', error.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
