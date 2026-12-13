import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../utils/password.js';

test('bcrypt salts each account and checks exact user input', async () => {
  const password = ' Example@123 ';
  const hash = await hashPassword(password);
  assert.match(hash, /^\$2[aby]\$12\$/);
  assert.notEqual(hash, await hashPassword(password));
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword(password.trim(), hash), false);
  assert.equal(await verifyPassword(password, password), false);
});

test('bcrypt never authenticates a truncated UTF-8 password', async () => {
  const password = 'é'.repeat(36);
  const hash = await hashPassword(password);
  assert.equal(await verifyPassword(password + 'x', hash), false);
  await assert.rejects(hashPassword(password + 'x'), /72/);
});
