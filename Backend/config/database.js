import oracledb from 'oracledb';
import { requirePassword } from './oracleProfile.js';
import { env } from './environment.js';

oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.fetchAsString = [oracledb.CLOB];

let pool = null;
let connecting;
let customExecutor = null;

if (env.oracle.clientLibDir) {
  try {
    oracledb.initOracleClient({ libDir: env.oracle.clientLibDir });
  } catch (err) {
    console.warn('Oracle Thick client init skipped/failed (using Thin mode):', err.message);
  }
}

function normalizeRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const normalized = {};
    for (const [k, v] of Object.entries(row)) {
      normalized[k.toLowerCase()] = v;
    }
    return normalized;
  });
}

export async function getPool() {
  if (pool) return pool;
  requirePassword(env.oracle);
  connecting ??= oracledb
    .createPool({
      user: env.oracle.user,
      password: env.oracle.password,
      connectString: env.oracle.connectString,
      poolMin: env.oracle.poolMin,
      poolMax: env.oracle.poolMax,
      poolIncrement: env.oracle.poolIncrement,
    })
    .then((created) => {
      pool = created;
      return created;
    })
    .finally(() => {
      connecting = null;
    });
  return connecting;
}

/**
 * Allows injecting a mock/test DB executor in unit tests.
 */
export function setCustomPool(mockExecutor) {
  customExecutor = mockExecutor;
}

export async function executeWrite(sql, binds = []) {
  if (customExecutor) return (await customExecutor.execute(sql, binds)).rowsAffected;
  const connection = await (await getPool()).getConnection();
  try {
    return (await connection.execute(sql, binds, { autoCommit: true })).rowsAffected;
  } finally {
    await connection.close();
  }
}

export async function query(sql, binds = []) {
  if (customExecutor) {
    const res = await customExecutor.execute(sql, binds);
    return normalizeRows(res.rows || res);
  }

  const activePool = await getPool();
  const connection = await activePool.getConnection();
  try {
    const result = await connection.execute(sql, binds, {
      autoCommit: true,
      outFormat: oracledb.OUT_FORMAT_OBJECT,
    });
    return normalizeRows(result.rows || []);
  } finally {
    await connection.close();
  }
}

export async function withTransaction(callback) {
  if (customExecutor) {
    const conn = await customExecutor.getConnection();
    const wrapped = {
      execute: async (sql, binds = []) => {
        const res = await conn.execute(sql, binds);
        return [normalizeRows(res.rows || res), res.rowsAffected];
      },
    };
    try {
      await conn.beginTransaction?.();
      const out = await callback(wrapped);
      await conn.commit?.();
      return out;
    } catch (err) {
      await conn.rollback?.();
      throw err;
    } finally {
      await conn.release?.();
    }
  }

  const activePool = await getPool();
  const connection = await activePool.getConnection();
  const txWrapper = {
    execute: async (sql, binds = []) => {
      const result = await connection.execute(sql, binds, {
        autoCommit: false,
        outFormat: oracledb.OUT_FORMAT_OBJECT,
      });
      return [normalizeRows(result.rows || []), result.rowsAffected];
    },
  };

  try {
    const result = await callback(txWrapper);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    await connection.close();
  }
}

export async function testConnection() {
  const activePool = await getPool();
  const conn = await activePool.getConnection();
  try {
    await conn.execute('SELECT 1 FROM DUAL');
    return true;
  } finally {
    await conn.close();
  }
}

export async function closePool() {
  if (pool) {
    await pool.close(10);
    pool = null;
  }
}
