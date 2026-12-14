import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import app from '../app.js';
import { setCustomPool } from '../config/database.js';
import { env } from '../config/environment.js';

function createMockPool(queryHandler) {
  return {
    execute: async (sql, params) => ({ rows: await queryHandler(sql, params) }),
    getConnection: async () => ({
      beginTransaction: async () => {},
      execute: async (sql, params) => ({ rows: await queryHandler(sql, params) }),
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    }),
  };
}

function makeToken(sub, role, sessionId = 'SES-TEST') {
  return jwt.sign({ sub, role, sessionId }, env.jwt.accessSecret, { expiresIn: '15m' });
}

test('GET /api/health returns 200', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

test('Unknown route returns 404', async () => {
  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
});

test('POST /api/auth/register validates fields and rejects under-18 DOB', async () => {
  const badRes = await request(app).post('/api/auth/register').send({ email: 'bad' });
  assert.equal(badRes.status, 422);

  const underageRes = await request(app).post('/api/auth/register').send({
    fullName: 'Young User',
    dob: '2015-01-01',
    email: 'young@example.com',
    mobile: '9876543210',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    termsAccepted: true,
    privacyAccepted: true,
  });
  assert.equal(underageRes.status, 400);
});

test('POST /api/auth/register returns 409 on duplicate email and 201 on valid registration', async () => {
  setCustomPool(
    createMockPool(async (sql) => {
      if (sql.includes('FROM users WHERE normalized_email')) {
        return [
          { id: 'USR-1', normalized_email: 'dup@example.com', normalized_mobile: '9999999999' },
        ];
      }
      return [];
    })
  );

  const dupRes = await request(app).post('/api/auth/register').send({
    fullName: 'Dup User',
    dob: '2002-05-10',
    email: 'dup@example.com',
    mobile: '9876543210',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    termsAccepted: true,
    privacyAccepted: true,
  });
  assert.equal(dupRes.status, 409);

  setCustomPool(createMockPool(async () => []));
  const okRes = await request(app).post('/api/auth/register').send({
    fullName: 'Valid User',
    dob: '2002-05-10',
    email: 'valid@example.com',
    mobile: '9876543210',
    password: 'Password@123',
    confirmPassword: 'Password@123',
    termsAccepted: true,
    privacyAccepted: true,
  });
  assert.equal(okRes.status, 201);
  assert.equal(okRes.body.success, true);
});

test('registration enforces inclusive birthday cutoffs and rejects invalid dates', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 5, 15, 12).getTime() });
  setCustomPool(createMockPool(async () => []));
  for (const [dob, status] of [
    ['2008-06-16', 400],
    ['2008-06-15', 201],
    ['1995-06-15', 201],
    ['1986-06-15', 201],
    ['1985-06-16', 201],
    ['1985-06-15', 400],
    ['1995-02-30', 400],
  ]) {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Boundary User',
      dob,
      email: 'boundary@example.test',
      mobile: '9876543210',
      password: 'Example@1234',
      confirmPassword: 'Example@1234',
      termsAccepted: true,
      privacyAccepted: true,
    });
    assert.equal(res.status, status, dob);
  }
});

test('POST /api/auth/login rejects invalid password (401) and respects lockout (429)', async () => {
  const hash = await bcrypt.hash('Correct@123', 4);
  setCustomPool(
    createMockPool(async (sql) => {
      if (sql.includes('FROM users u')) {
        return [
          {
            id: 'USR-1',
            full_name: 'Test User',
            email: 'test@example.com',
            mobile: '9876543210',
            password_hash: hash,
            role: 'user',
            account_status: 'Active',
            verification_status: 'Verified',
            failed_login_attempts: 0,
            lockout_until: null,
          },
        ];
      }
      return [];
    })
  );

  const wrongRes = await request(app).post('/api/auth/login').send({
    identifier: 'test@example.com',
    password: 'WrongPassword',
  });
  assert.equal(wrongRes.status, 401);

  setCustomPool(
    createMockPool(async (sql) => {
      if (sql.includes('FROM users u')) {
        return [
          {
            id: 'USR-1',
            password_hash: hash,
            role: 'user',
            account_status: 'Active',
            lockout_until: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          },
        ];
      }
      return [];
    })
  );

  const lockedRes = await request(app).post('/api/auth/login').send({
    identifier: 'test@example.com',
    password: 'Correct@123',
  });
  assert.equal(lockedRes.status, 429);
});

test('RBAC blocks unauthenticated requests (401), user->admin (403), and admin->superadmin (403)', async () => {
  const unauth = await request(app).get('/api/admin/overview');
  assert.equal(unauth.status, 401);

  setCustomPool(
    createMockPool(async (sql, params) => {
      if (sql.includes('FROM users u')) {
        const isAdmin = params[0] === 'ADM-1';
        return [
          {
            id: params[0],
            full_name: isAdmin ? 'Admin' : 'User',
            email: 'a@b.com',
            mobile: '9876543210',
            role: isAdmin ? 'admin' : 'user',
            email_verified: 1,
            mobile_verified: 1,
            verification_status: 'Verified',
            account_status: 'Active',
            admin_permissions_json: ['*'],
          },
        ];
      }
      if (sql.includes('FROM user_sessions')) {
        return [
          { id: 'SES-TEST', is_active: 1, expires_at: new Date(Date.now() + 60000).toISOString() },
        ];
      }
      return [];
    })
  );

  const userToken = makeToken('USR-1', 'user');
  const userToAdmin = await request(app)
    .get('/api/admin/overview')
    .set('Authorization', `Bearer ${userToken}`);
  assert.equal(userToAdmin.status, 403);

  const adminToken = makeToken('ADM-1', 'admin');
  const adminToSuper = await request(app)
    .get('/api/super-admin/admins')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminToSuper.status, 403);
});

test('POST /api/reviews enforces completed-stay eligibility (403 for non-completed booking)', async () => {
  setCustomPool(
    createMockPool(async (sql, params) => {
      if (sql.includes('FROM users u')) {
        return [
          {
            id: 'USR-1',
            full_name: 'User',
            email: 'u@b.com',
            mobile: '9876543210',
            role: 'user',
            email_verified: 1,
            mobile_verified: 1,
            verification_status: 'Verified',
            account_status: 'Active',
          },
        ];
      }
      if (sql.includes('FROM user_sessions')) {
        return [
          { id: 'SES-TEST', is_active: 1, expires_at: new Date(Date.now() + 60000).toISOString() },
        ];
      }
      if (sql.includes('FROM bookings WHERE id')) {
        return [{ id: params[0], room_id: 'RM-1', status: 'Confirmed' }];
      }
      return [];
    })
  );

  const token = makeToken('USR-1', 'user');
  const res = await request(app)
    .post('/api/reviews')
    .set('Authorization', `Bearer ${token}`)
    .send({ bookingId: 'BKG-1', overallRating: 5, writtenFeedback: 'Great stay!' });
  assert.equal(res.status, 403);
});
