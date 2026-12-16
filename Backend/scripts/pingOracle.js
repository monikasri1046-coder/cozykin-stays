const profile = process.argv[2];
if (profile) process.env.ORACLE_PROFILE = profile;
const { env } = await import('../config/environment.js');
const { query, closePool } = await import('../config/database.js');
try {
  const [result] = await query(
    "SELECT USER AS schema_name, SYS_CONTEXT('USERENV','CON_NAME') AS pdb FROM dual"
  );
  console.log(env.oracle.profile, result.schema_name, result.pdb);
} catch (error) {
  console.error('Oracle connection failed for', env.oracle.profile, error.code || error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
