import mysql from 'mysql2/promise';
import { env } from './environment.js';

let pool = null;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: 15,
      queueLimit: 0,
      timezone: 'Z',
    });
  }
  return pool;
}

/**
 * Allows injecting a mock/test DB executor in unit tests.
 */
export function setCustomPool(customPool) {
  pool = customPool;
}

export async function query(sql, params = []) {
  const activePool = getPool();
  const [rows] = await activePool.execute(sql, params);
  return rows;
}

export async function withTransaction(callback) {
  const activePool = getPool();
  const connection = await activePool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function testConnection() {
  const activePool = getPool();
  const conn = await activePool.getConnection();
  await conn.ping();
  conn.release();
  return true;
}
