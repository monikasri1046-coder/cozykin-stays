import { closePool, withTransaction } from '../config/database.js';
import { env } from '../config/environment.js';

// Fixed application allowlist in reverse migration order. Keep role definitions.
const tables = [
  'verification_events',
  'refund_dispatches',
  'payment_events',
  'notification_state',
  'leave_requests',
  'contact_messages',
  'data_requests',
  'user_consents',
  'emergency_requests',
  'audit_logs',
  'admin_actions',
  'appeals',
  'blocked_users',
  'complaints',
  'reviews',
  'notifications',
  'refunds',
  'payments',
  'replacement_confirmations',
  'replacement_approvals',
  'replacement_candidates',
  'replacement_requests',
  'roommate_chats',
  'roommate_matches',
  'match_acceptances',
  'match_requests',
  'check_out_records',
  'check_in_records',
  'room_memberships',
  'bookings',
  'room_amenities',
  'room_images',
  'rooms',
  'user_preferences',
  'user_documents',
  'user_verifications',
  'user_sessions',
  'otp_verifications',
  'users',
];

async function main() {
  const { user, connectString } = env.oracle;
  if (
    process.env.NODE_ENV !== 'development' ||
    !/^(localhost|127\.0\.0\.1):\d+\/[\w.-]+$/i.test(connectString)
  ) {
    throw Error('Cleanup requires explicit NODE_ENV=development and a local Oracle service.');
  }
  const args = process.argv.slice(2);
  const preview = args.length === 1 && args[0] === '--preview';
  const confirmation = '--confirm=' + user.toUpperCase();
  if (!preview && (args.length !== 1 || args[0] !== confirmation)) {
    throw Error('Run npm run db:clear:check first. No records changed.');
  }
  console.log('Target:', user, connectString);
  const counts = await withTransaction(async (conn) => {
    const [[identity]] = await conn.execute(
      "SELECT USER AS account_name, SYS_CONTEXT('USERENV','CURRENT_SCHEMA') AS schema_name FROM dual"
    );
    if (
      identity.account_name !== user.toUpperCase() ||
      identity.schema_name !== identity.account_name ||
      ['SYS', 'SYSTEM'].includes(identity.account_name)
    )
      throw Error('Unexpected Oracle schema.');
    const [owned] = await conn.execute('SELECT table_name FROM user_tables');
    const names = new Set(owned.map((row) => row.table_name.toLowerCase()));
    if (!tables.every((table) => names.has(table)))
      throw Error('Incomplete schema. Check migrations first.');
    const result = {};
    for (const table of tables) {
      if (preview) {
        const [[row]] = await conn.execute('SELECT COUNT(*) AS total FROM ' + table);
        result[table] = row.total;
      } else {
        const [, affected] = await conn.execute('DELETE FROM ' + table);
        result[table] = affected;
      }
    }
    return result;
  });
  console.table(counts);
  if (preview) {
    console.log(
      'Preview only. Clearing removes ALL application accounts including superadmins, bookings and payments.'
    );
    console.log('To delete the listed records: npm run db:clear -- ' + confirmation);
  } else console.log('Application records cleared. Roles, schema and uploaded files retained.');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(closePool);
