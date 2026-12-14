import { readFileSync } from 'node:fs';
import { query, closePool } from '../config/database.js';
import request from 'supertest';
import app from '../app.js';

try {
  const ddl = [
    '001_initial_schema_oracle.sql',
    '003_workflows.sql',
    '004_notification_state.sql',
    '005_payment_events.sql',
    '006_verification_events.sql',
  ]
    .map((name) => readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8'))
    .join('\n');
  const columns = await query('SELECT table_name, column_name FROM user_tab_columns');
  const actual = new Set(columns.map((c) => c.table_name + '.' + c.column_name));
  const missing = [];
  for (const [, table, body] of ddl.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/gi)) {
    for (const [, column] of body.matchAll(
      /^\s*(\w+)\s+(?:VARCHAR2|NUMBER|DATE|TIMESTAMP|CLOB|BLOB)\b/gim
    )) {
      const name = (table + '.' + column).toUpperCase();
      if (!actual.has(name)) missing.push(name);
    }
  }
  if (missing.length) throw Error('Missing columns: ' + missing.join(', '));
  const capacity = await query(
    "SELECT status, validated FROM user_constraints WHERE table_name='ROOMS' AND constraint_name='CK_ROOMS_CAPACITY'"
  );
  if (capacity[0]?.status !== 'ENABLED' || capacity[0]?.validated !== 'VALIDATED')
    throw Error('Room capacity constraint missing or inactive. Run npm run migrate.');
  const list = await request(app).get('/api/rooms').expect(200);
  const rooms = list.body.data;
  if (rooms.length) {
    const path = '/api/rooms/' + encodeURIComponent(rooms[0].id);
    await request(app).get(path).expect(200);
    await request(app)
      .get(path + '/availability')
      .expect(200);
  }
  console.log('Oracle columns and public room routes OK. Active listings:', rooms.length);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
