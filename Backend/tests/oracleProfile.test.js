import test from 'node:test';
import assert from 'node:assert/strict';
import { oracleProfile, requirePassword } from '../config/oracleProfile.js';

const settings = {
  ORACLE_LOCAL_USER: 'COZYKIN',
  ORACLE_LOCAL_CONNECT_STRING: 'localhost:1521/XEPDB1',
  ORACLE_DOCKER_USER: 'cozykin_stays',
  ORACLE_DOCKER_CONNECT_STRING: 'localhost:1522/FREEPDB1',
  ORACLE_DOCKER_PASSWORD: 'container-test',
  ORACLE_PASSWORD: 'legacy-test',
};
test('local never borrows Docker or legacy credentials', () => {
  const local = oracleProfile({ ...settings, ORACLE_PROFILE: 'local' });
  assert.equal(local.user, 'COZYKIN');
  assert.throws(() => requirePassword(local), /ORACLE_LOCAL_PASSWORD/);
});
test('Docker and legacy settings remain separate', () => {
  const docker = oracleProfile({ ...settings, ORACLE_PROFILE: 'docker' });
  assert.equal(docker.password, 'container-test');
  assert.equal(docker.connectString, settings.ORACLE_DOCKER_CONNECT_STRING);
  assert.equal(oracleProfile(settings).password, 'legacy-test');
  assert.throws(() => oracleProfile({ ORACLE_PROFILE: 'dockre' }));
  assert.throws(() => oracleProfile({ ORACLE_PROFILE: 'docker' }));
});
