import { hashPassword, verifyPassword } from '../utils/password.js';
import { env } from '../config/environment.js';
import { closePool, withTransaction } from '../config/database.js';
import { normalizeEmail, normalizeIndianMobile } from '../utils/encryption.js';

const rooms = [
  ['SAMPLE-101', 'Garden View', 'Pune', '101 Sample Lane', 8500, 2, 0],
  ['SAMPLE-102', 'Maple Studio', 'Bengaluru', '102 Sample Lane', 12500, 1, 12500],
  ['SAMPLE-103', 'Sunrise House', 'Hyderabad', '103 Sample Lane', 7200, 3, 7200],
];
const accounts = [
  ['admin', 'Sample Manager', 'manager@example.test', '9000000101'],
  ['user', 'Sample Resident', 'resident@example.test', '9000000102'],
  ['user', 'Sample Student', 'student@example.test', '9000000103'],
];
const review = process.argv.includes('--review');
if (review) accounts.push(['user', 'Review Applicant', 'applicant@example.test', '9000000104']);
const preview = process.argv.includes('--dry-run');
const rollbackPreview = new Error('Preview rollback');

// Only constant table and column names from the fixtures enter the SQL text.
async function populate(conn, hashes, checkPassword) {
  const report = {};
  const counts = (table) => (report[table] ??= { existing: 0, inserted: 0, skipped: 0 });
  async function insert(table, fields, key = { id: fields.id }) {
    const names = Object.keys(fields);
    const placeholders = names.map((_, i) => ':' + (i + 1));
    const where = Object.keys(key).map((name, i) => name + '=:' + (names.length + i + 1));
    const [, count] = await conn.execute(
      `INSERT INTO ${table} (${names.join(',')})
       SELECT ${placeholders.join(',')} FROM dual
       WHERE NOT EXISTS (SELECT 1 FROM ${table} WHERE ${where.join(' AND ')})`,
      [...Object.values(fields), ...Object.values(key)]
    );
    if (count !== 0 && count !== 1) throw Error('Unexpected insert count for ' + table);
    counts(table)[count ? 'inserted' : 'existing']++;
    return count;
  }
  for (const [id, name, city, address, rent, capacity, deposit] of rooms) {
    const [conflicts] = await conn.execute('SELECT id FROM rooms WHERE room_number=:1 AND id<>:2', [
      id,
      id,
    ]);
    if (conflicts.length)
      throw Error('Sample room number already belongs to another listing: ' + id);
    await insert('rooms', {
      id,
      room_number: id,
      room_name: name,
      location: city,
      address,
      monthly_rent: rent,
      security_deposit: deposit,
      room_type: capacity === 1 ? 'Single' : 'Shared',
      total_beds: capacity,
      available_beds: capacity,
      ac_available: capacity === 1 ? 1 : 0,
    });
    for (const amenity_name of ['Wi-Fi', 'Study desk']) {
      const fields = { room_id: id, amenity_name };
      await insert('room_amenities', fields, fields);
    }
  }
  if (!hashes.length) return report;
  for (const [i, [role, name, email, mobile]] of accounts.entries()) {
    const id = 'SAMPLE-ACCOUNT-' + i;
    const [roles] = await conn.execute('SELECT id FROM roles WHERE name=:1', [role]);
    if (!roles.length) throw Error('Missing role ' + role + '. Apply the schema first.');
    const normalized_email = normalizeEmail(email);
    const normalized_mobile = normalizeIndianMobile(mobile);
    const [existing] = await conn.execute(
      'SELECT id,role_id,normalized_email,normalized_mobile,password_hash FROM users WHERE id=:1 OR normalized_email=:2 OR normalized_mobile=:3',
      [id, normalized_email, normalized_mobile]
    );
    if (
      existing.some(
        (u) =>
          u.id !== id ||
          u.role_id !== roles[0].id ||
          u.normalized_email !== normalized_email ||
          u.normalized_mobile !== normalized_mobile
      )
    )
      throw Error('Sample identity conflict for ' + id + '. No accounts changed.');
    if (
      checkPassword &&
      existing.length &&
      !(await verifyPassword(checkPassword, existing[0].password_hash))
    ) {
      console.warn(email + ' already has a different password. Existing credentials preserved.');
    }
    await insert('users', {
      id,
      role_id: roles[0].id,
      full_name: name,
      gender: role === 'user' ? 'Female' : 'Prefer not to say',
      email,
      normalized_email,
      mobile,
      normalized_mobile,
      password_hash: hashes[i],
      email_verified: 1,
      mobile_verified: 1,
      verification_status: i === 3 ? 'Pending' : 'Verified',
      account_status: 'Active',
      admin_permissions_json: role === 'admin' ? '["*"]' : null,
    });
    if (role === 'user') {
      await insert(
        'user_preferences',
        { user_id: id, min_budget: 6000, max_budget: 12000, preferred_location: 'Pune' },
        { user_id: id }
      );
    }
  }
  const resident = 'SAMPLE-ACCOUNT-1',
    student = 'SAMPLE-ACCOUNT-2';
  const [other] = await conn.execute(
    `SELECT id FROM bookings WHERE user_id=:1 AND id<>:2
    AND status IN ('Pending','Approved','Payment Pending','Confirmed')`,
    [resident, 'SAMPLE-BOOKING']
  );
  const [room] = await conn.execute("SELECT * FROM rooms WHERE id='SAMPLE-101'");
  const [booking] = await conn.execute("SELECT id FROM bookings WHERE id='SAMPLE-BOOKING'");
  if (booking.length) {
    counts('bookings').existing++;
  } else if (
    !other.length &&
    room[0].available_beds > 0 &&
    room[0].availability_status === 'Available'
  ) {
    await insert('bookings', {
      id: 'SAMPLE-BOOKING',
      user_id: resident,
      room_id: room[0].id,
      joining_date: new Date(),
      stay_duration_months: 6,
      monthly_rent: room[0].monthly_rent,
      security_deposit: room[0].security_deposit,
      agreement_accepted: 1,
      status: 'Pending',
    });
  } else {
    counts('bookings').skipped++;
    if (checkPassword)
      console.log(
        'Booking skipped because the resident has an active request or the room is unavailable.'
      );
  }
  await insert('roommate_matches', {
    id: 'SAMPLE-MATCH',
    user_one_id: resident,
    user_two_id: student,
    compatibility_score: 88,
  });
  await insert('roommate_chats', {
    id: 'SAMPLE-MESSAGE',
    match_id: 'SAMPLE-MATCH',
    sender_id: student,
    receiver_id: resident,
    message_type: 'text',
    message_text: 'Would you like to visit Garden View this weekend?',
  });
  await insert('notifications', {
    id: 'SAMPLE-NOTICE',
    user_id: resident,
    category: 'Chat',
    title: 'Welcome to Cozykin',
    message: 'Your sample conversation is available in Messages.',
  });
  await insert('complaints', {
    id: 'SAMPLE-TICKET',
    reporter_id: student,
    room_id: 'SAMPLE-103',
    category: 'Maintenance',
    description: 'Please check the reading light by the window.',
  });
  return report;
}

async function seed() {
  if (env.isProd) throw Error('Sample data is disabled in production.');
  if (process.argv.slice(2).some((arg) => !['--dry-run', '--review'].includes(arg)))
    throw Error('Use --dry-run or --review.');
  if (review && (process.env.NODE_ENV !== 'development' || !process.env.SEED_PASSWORD))
    throw Error('Review fixtures require development and SEED_PASSWORD.');
  const password = process.env.SEED_PASSWORD;
  if (password && (password.length < 12 || Buffer.byteLength(password) > 72))
    throw Error('Use 12 or more characters and at most 72 bytes for SEED_PASSWORD.');
  const hashes = password ? await Promise.all(accounts.map(() => hashPassword(password))) : [];
  if (!password)
    console.log('Rooms and amenities only. Set SEED_PASSWORD for accounts and linked workflows.');
  await withTransaction(async (conn) => {
    const report = await populate(conn, hashes, password);
    const rows = Object.values(report);
    const total = (key) => rows.reduce((sum, row) => sum + row[key], 0);
    const label = preview ? 'would insert' : 'inserted';
    console.table(
      Object.fromEntries(
        Object.entries(report).map(([table, row]) => [
          table,
          { existing: row.existing, [label]: row.inserted, skipped: row.skipped },
        ])
      )
    );
    console.log(
      'Existing sample records: ' + total('existing') + '. Skipped: ' + total('skipped') + '.'
    );
    if (!total('inserted'))
      console.log('No new sample rows needed. Existing records stay unchanged.');
    if (preview) {
      const repeat = await populate(conn, hashes);
      if (Object.values(repeat).some((row) => row.inserted !== 0))
        throw Error('Repeated seed inserted duplicate records.');
      throw rollbackPreview;
    }
  });
  console.log('Seed complete. Existing passwords and edited records were preserved.');
}

seed()
  .catch((error) => {
    if (error === rollbackPreview)
      return console.log('Duplicate check passed. Preview rolled back.');
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(closePool);
