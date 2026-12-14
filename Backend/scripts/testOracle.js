import http from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
const { io } = createRequire(new URL('../../Frontend/package.json', import.meta.url))(
  'socket.io-client'
);
// Run explicitly on a development schema. All DML uses one uncommitted connection.
import assert from 'node:assert/strict';
import { randomUUID, randomInt, createHmac } from 'node:crypto';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import request from 'supertest';
import { env } from '../config/environment.js';
import { getPool, setCustomPool, closePool } from '../config/database.js';
import { existsSync, mkdtempSync, readdirSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (env.isProd) throw Error('Use a development database.');
env.email.host = '';
env.payment.keyId = '';
const originalFetch = globalThis.fetch;
const db = await (await getPool()).getConnection();
// Resolve upload storage under a unique temporary directory, never the live vault.
const workspace = process.cwd();
const scratch = mkdtempSync(join(tmpdir(), 'cozykin-oracle-'));
process.chdir(scratch);
const { default: app } = await import('../app.js').finally(() => process.chdir(workspace));
const { attachRealtime } = await import('../services/realtimeService.js');
const execute = async (sql, params = []) => {
  try {
    return await db.execute(sql, params, { autoCommit: false });
  } catch (err) {
    console.error(sql, err.message);
    throw err;
  }
};
setCustomPool({ execute, getConnection: async () => ({ execute }) });

async function call(client, method, path, body, status) {
  const response = await client[method]('/api/' + path).send(body);
  assert.ok(
    status ? response.status === status : response.status < 300,
    method + ' ' + path + ' ' + response.status + ' ' + response.body.message
  );
  return response.body.data;
}

const credentials = new WeakMap();
const server = http.createServer(app);
const realtime = attachRealtime(server);
const clients = [];
async function connect(client) {
  const socket = io('http://127.0.0.1:' + server.address().port, {
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
    extraHeaders: { Cookie: credentials.get(client), Origin: env.frontendUrl },
  });
  clients.push(socket);
  await once(socket, 'connect', { signal: AbortSignal.timeout(5000) });
  return socket;
}
async function account(role, testPasswordChange = false) {
  const id = randomUUID();
  const email = id + '@example.test';
  const mobile = '9' + randomInt(100000000, 999999999);
  const password = randomUUID() + 'Ax1!';
  await execute(
    `INSERT INTO users (id,role_id,full_name,email,normalized_email,mobile,normalized_mobile,
    password_hash,email_verified,mobile_verified,account_status,verification_status)
    VALUES (:1,(SELECT id FROM roles WHERE name=:2),'Test Account',:3,:4,:5,:6,:7,1,1,'Active','Verified')`,
    [id, role, email, email, mobile, mobile, await bcrypt.hash(password, 4)]
  );
  const client = request.agent(app);
  const login = await client
    .post('/api/auth/login')
    .send({ identifier: email, password })
    .expect(200);
  credentials.set(client, login.headers['set-cookie'].map((c) => c.split(';')[0]).join('; '));
  assert.equal((await call(client, 'get', 'users/me')).id, id);
  if (testPasswordChange) {
    const other = request.agent(app);
    await other.post('/api/auth/login').send({ identifier: email, password }).expect(200);
    const newPassword = randomUUID() + 'Ax1!';
    await call(client, 'post', 'auth/change-password', { currentPassword: password, newPassword });
    await other.get('/api/users/me').expect(401);
    await other.post('/api/auth/refresh').send({}).expect(401);
    await other.post('/api/auth/login').send({ identifier: email, password }).expect(401);
    await other
      .post('/api/auth/login')
      .send({ identifier: email, password: newPassword })
      .expect(200);
    await client.get('/api/users/me').expect(200);
  }
  return client;
}

try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const admin = await account('superadmin');
  const user = await account('user');
  const peer = await account('user');
  const manager = await account('admin', true);
  const managerId = (await call(manager, 'get', 'users/me')).id;
  await call(admin, 'patch', 'super-admin/admins/' + managerId, { permissions: ['rooms'] });
  await call(manager, 'get', 'admin/security', undefined, 403);
  const partner = await call(peer, 'get', 'users/me');
  const prefs = { minBudget: 6000, maxBudget: 9000, preferredLocation: 'Pune' };
  await call(peer, 'put', 'preferences', prefs);
  await call(user, 'put', 'preferences', prefs);
  const discoverable = async () =>
    (await call(user, 'get', 'roommates/find')).some((row) => row.id === partner.id);
  assert.equal(await discoverable(), true);
  await call(user, 'post', 'roommates/requests', { receiverId: managerId }, 400);
  const match = await call(user, 'post', 'roommates/requests', { receiverId: partner.id });
  assert.equal(await discoverable(), false);
  await call(user, 'post', 'roommates/requests', { receiverId: partner.id }, 409);
  const respond = 'roommates/requests/' + match.id + '/respond';
  await call(peer, 'patch', respond, { decision: 'Accept' });
  await call(peer, 'patch', respond, { decision: 'Accept' }, 409);
  const { matchId } = await call(user, 'patch', respond, { decision: 'Accept' });
  assert.equal(await discoverable(), false);
  await call(user, 'post', 'roommates/requests', { receiverId: partner.id }, 409);
  const caller = await connect(user);
  let receiver = await connect(peer);
  const outsider = await connect(manager);
  assert.equal(await outsider.timeout(3000).emitWithAck('chat:join', matchId), false);
  assert.equal(await caller.timeout(3000).emitWithAck('chat:join', matchId), true);
  const incoming = once(receiver, 'webrtc:signal', { signal: AbortSignal.timeout(5000) });
  caller.emit('webrtc:signal', { matchId, signal: { type: 'offer', sdp: 'synthetic' } });
  assert.equal((await incoming)[0].signal.type, 'offer');
  receiver.disconnect();
  receiver = await connect(peer);
  const received = once(receiver, 'chat:message', { signal: AbortSignal.timeout(5000) });
  caller.emit('chat:message', { matchId });
  assert.equal((await received)[0].matchId, matchId);
  await call(peer, 'post', 'chat/' + matchId + '/messages', { messageText: 'Hello' });
  assert.equal((await call(user, 'get', 'chat/' + matchId + '/messages')).length, 1);
  await call(user, 'put', 'users/me', { city: 'Pune' });
  await call(user, 'put', 'users/me/consents', { purposeId: 'updates', granted: true });
  await call(user, 'post', 'contact', {
    name: 'Testing',
    email: 'test@example.test',
    subject: 'Help',
    message: 'Connection test',
  });
  await call(admin, 'get', 'admin/contact');
  // Exercise registration and recovery using only in-process provider doubles.
  const originalTransport = nodemailer.createTransport;
  const codes = {};
  const address = randomUUID() + '@example.test';
  const number = '8' + randomInt(100000000, 999999999);
  const pass = randomUUID() + 'Ab1!';
  const newUser = request.agent(app);
  await call(newUser, 'post', 'auth/register', {
    fullName: 'Test Registration',
    email: address,
    mobile: number,
    dob: new Date().getFullYear() - 22 + '-01-01',
    password: pass,
    confirmPassword: pass,
    termsAccepted: true,
    privacyAccepted: true,
  });
  env.email = { host: 'local.invalid', user: 'mock', password: 'mock', from: 'test@example.test' };
  let delivery = false;
  nodemailer.createTransport = () => ({
    async sendMail(mail) {
      if (!delivery) throw Error('Simulated provider error');
      if (mail.text?.includes('OTP')) codes.email = mail.text.match(/\d{6}/)[0];
      return { messageId: randomUUID() };
    },
  });
  process.env.SMS_PROVIDER = 'relay';
  process.env.SMS_ENDPOINT = 'https://test.invalid/otp';
  process.env.SMS_TOKEN = 'mock';
  globalThis.fetch = async (url, options) => {
    assert.equal(url, process.env.SMS_ENDPOINT);
    codes.mobile = JSON.parse(options.body).otp;
    return Response.json({ delivered: delivery });
  };
  const send = (channel, target, purpose = 'registration') =>
    call(newUser, 'post', 'auth/send-' + channel + '-otp', { target, purpose });
  const verify = (channel, target, status = 200) =>
    call(
      newUser,
      'post',
      'auth/verify-' + channel + '-otp',
      { target, otp: codes[channel] },
      status
    );
  assert.equal((await send('email', address)).delivered, false);
  assert.equal((await send('mobile', number)).delivered, false);
  await verify('mobile', number, 400);
  delivery = true;
  await send('email', address);
  await execute(
    "UPDATE otp_verifications SET expires_at=CURRENT_TIMESTAMP-INTERVAL '1' MINUTE WHERE target_identifier=:1",
    [address]
  );
  await verify('email', address, 400);
  await send('email', address);
  await verify('email', address);
  await verify('email', address, 400);
  await call(newUser, 'post', 'auth/complete-registration', { email: address }, 400);
  await send('mobile', number);
  await verify('mobile', number);
  await call(newUser, 'post', 'auth/complete-registration', { email: address });
  await call(newUser, 'post', 'auth/login', { identifier: address, password: pass });
  const changed = randomUUID() + '@example.test';
  await send('email', changed, 'email_change');
  await call(newUser, 'put', 'users/me/contact', { email: changed, otp: codes.email });
  await call(newUser, 'post', 'auth/forgot-password', { identifier: changed });
  const newPassword = randomUUID() + 'Aa1!';
  await call(newUser, 'post', 'auth/reset-password', {
    email: changed,
    otp: codes.email,
    newPassword,
  });
  await call(newUser, 'get', 'users/me', undefined, 401);
  await call(newUser, 'post', 'auth/login', { identifier: changed, password: newPassword });
  env.email.host = '';
  nodemailer.createTransport = originalTransport;
  globalThis.fetch = originalFetch;
  const applicant = await account('user');
  const applicantId = (await call(applicant, 'get', 'users/me')).id;
  await execute("UPDATE users SET verification_status='Pending' WHERE id=:1", [applicantId]);
  const fixture = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  );
  const submit = () =>
    applicant
      .post('/api/verification/submit')
      .field('consent', 'true')
      .field('olderPhoto', 'true')
      .field('documentType', 'Passport')
      .field('documentReference', applicantId)
      .attach('idFront', fixture, 'front.png')
      .attach('liveSelfie', fixture, 'selfie.png');
  await call(applicant, 'post', 'verification/submit', { documentType: 'Aadhaar Card' }, 400);
  await call(applicant, 'post', 'verification/assistance', { consent: true }, 201);
  await call(applicant, 'post', 'verification/assistance', { consent: true }, 409);
  const status = () => call(applicant, 'get', 'verification/status');
  const initial = await status();
  assert.equal(initial.review_method, 'Assisted');
  const reviewIdentity = 'verification/admin/' + applicantId + '/review';
  const info = {
    decision: 'Information requested',
    notes: 'Use a current licence',
    revision: initial.revision,
  };
  await call(manager, 'patch', reviewIdentity, info, 403);
  await call(
    admin,
    'patch',
    reviewIdentity,
    { decision: 'Verified', revision: initial.revision },
    400
  );
  await call(admin, 'patch', reviewIdentity, info);
  assert.equal((await status()).stage, 'Information requested');
  const submission = await submit().expect(201);
  await call(admin, 'patch', reviewIdentity, info, 409);
  await submit().expect(409);
  const documentPath =
    '/api/verification/documents/' + submission.body.data.uploadedDocuments[0].docId;
  await peer.get(documentPath).expect(403);
  await manager.get(documentPath).expect(403);
  const download = await admin.get(documentPath).expect(200);
  assert.deepEqual(download.body, fixture);
  assert.equal(download.headers['cache-control'], 'no-store');
  await call(admin, 'patch', reviewIdentity, {
    decision: 'Rejected',
    notes: 'Retry',
    revision: (await status()).revision,
  });
  await submit().expect(201);
  assert.equal((await call(applicant, 'get', 'verification/status')).status, 'Under Review');
  assert.equal(
    (await call(admin, 'get', 'verification/admin/' + applicantId + '/documents')).length,
    2
  );
  await admin.get(documentPath).expect(404);
  assert.equal((await status()).review_method, 'Alternative');
  await call(admin, 'patch', reviewIdentity, {
    decision: 'Verified',
    checked: true,
    revision: (await status()).revision,
  });
  await call(applicant, 'post', 'verification/assistance', { consent: true }, 409);
  assert.equal((await call(applicant, 'get', 'users/me')).verification_status, 'Verified');
  const sharedId = randomUUID();
  const directId = randomUUID();
  await execute(
    `INSERT INTO notifications (id,target_role,category,title,message,created_at)
    VALUES (:1,'admin','Test','Shared','Test',CURRENT_TIMESTAMP + INTERVAL '1' DAY)`,
    [sharedId]
  );
  await execute(
    `INSERT INTO notifications (id,user_id,target_role,category,title,message,created_at)
    VALUES (:1,:2,'admin','Test','Private','Test',CURRENT_TIMESTAMP + INTERVAL '1' DAY)`,
    [directId, managerId]
  );
  const sharedPath = 'notifications/' + sharedId;
  const findShared = async (client) =>
    (await call(client, 'get', 'notifications')).notifications.find((n) => n.id === sharedId);
  await call(user, 'patch', sharedPath + '/read', {}, 404);
  await call(admin, 'delete', 'notifications/' + directId, undefined, 404);
  await call(manager, 'patch', sharedPath + '/read', {});
  assert.equal((await findShared(manager)).is_read, 1);
  assert.equal((await findShared(admin)).is_read, 0);
  await call(manager, 'delete', sharedPath);
  await call(manager, 'patch', 'notifications/read-all', {});
  assert.equal(await findShared(manager), undefined);
  assert.equal((await findShared(admin)).is_read, 0);
  assert.equal((await call(manager, 'get', 'notifications')).unreadCount, 0);
  const room = {
    roomName: 'Test suite',
    roomNumber: randomUUID(),
    roomType: 'Single',
    address: 'Test address',
    location: 'Test City',
    totalBeds: 1,
    monthlyRent: 8000,
    securityDeposit: 5000,
    amenities: ['Desk'],
  };
  await call(user, 'post', 'rooms', room, 403);
  const { id } = await call(admin, 'post', 'rooms', room);
  await call(admin, 'put', 'rooms/' + id, { monthlyRent: 8200 });
  await call(admin, 'put', 'rooms/' + id, {
    acAvailable: false,
    description: 'Desk',
    availableBeds: 0,
  });
  const unavailableCount = (await call(admin, 'get', 'admin/overview')).availableRooms;
  await call(admin, 'put', 'rooms/' + id, { availableBeds: 1, availabilityStatus: 'Maintenance' });
  assert.equal((await call(admin, 'get', 'admin/overview')).availableRooms, unavailableCount);
  await call(admin, 'put', 'rooms/' + id, {
    availableBeds: 0,
    availabilityStatus: 'Fully Occupied',
  });
  const closed = await call(user, 'get', 'rooms/' + id);
  assert.equal(closed.availability_status, 'Fully Occupied');
  assert.equal(closed.ac_available, 0);
  await call(admin, 'put', 'rooms/' + id, { acAvailable: true, description: '', availableBeds: 1 });
  const detail = await call(user, 'get', 'rooms/' + id);
  assert.equal(detail.description, null);
  assert.equal(detail.availability_status, 'Available');
  assert.equal(detail.monthly_rent, 8200);
  assert.deepEqual(detail.amenities, ['Desk']);
  assert.ok(
    (await call(user, 'get', 'rooms?minRent=8200&maxRent=8200&acAvailable=true')).some(
      (r) => r.id === id
    )
  );
  assert.ok(!(await call(user, 'get', 'rooms?minRent=8201')).some((r) => r.id === id));
  await call(user, 'get', 'rooms?minRent=8000&maxRent=5000', undefined, 400);
  await call(user, 'put', 'preferences', { minBudget: 6000, maxBudget: 9000 });
  for (const path of [
    'users/me/history',
    'users/me/consents',
    'users/me/data-requests',
    'users/me/appeals',
    'auth/sessions',
    'verification/status',
    'preferences',
    'roommates/find',
    'roommates/requests',
    'chat/conversations',
    'bookings/my',
    'replacements/my-workflow',
    'replacements/invitations',
    'stay/current',
    'stay/emergency-leave',
    'payments/my',
    'notifications',
    'reviews/my',
    'reviews/complaints/my',
    'reviews/room/' + id,
  ])
    await call(user, 'get', path);
  for (const path of [
    'admin/security',
    'admin/overview',
    'admin/users',
    'admin/users?search=Test',
    'admin/appeals',
    'admin/checkouts',
    'admin/reviews',
    'admin/emergency-requests',
    'admin/complaints',
    'admin/replacements',
    'admin/bookings',
    'verification/admin/queue',
    'super-admin/admins',
    'super-admin/audit-logs',
  ])
    await call(admin, 'get', path);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format();
  const { bookingId } = await call(user, 'post', 'bookings', {
    roomId: id,
    joiningDate: today,
    stayDurationMonths: 3,
    agreementAccepted: true,
  });
  await call(admin, 'delete', 'rooms/' + id, undefined, 409);
  await call(admin, 'patch', 'bookings/admin/' + bookingId + '/review', { decision: 'Approved' });
  await execute('SAVEPOINT before_payment');
  const orderId = randomUUID(),
    paymentId = randomUUID();
  env.payment.keySecret = randomUUID();
  env.payment.keyId = 'rzp_test_simulated';
  env.payment.webhookSecret = randomUUID();
  process.env.ENABLE_SANDBOX_REFUNDS = 'true';
  const captured = {
    id: paymentId,
    order_id: orderId,
    status: 'captured',
    captured: true,
    amount: 500000,
    currency: 'INR',
  };
  const gatewayRefund = {
    id: 'rfnd_' + randomUUID(),
    payment_id: paymentId,
    status: 'pending',
    currency: 'INR',
    amount: 500000,
  };
  const attempts = [];
  let ordersCreated = 0;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/orders')) {
      ordersCreated++;
      const order = JSON.parse(options.body);
      assert.equal(order.amount, captured.amount);
      return Response.json({ id: orderId, amount: order.amount, currency: order.currency });
    }
    if (url.endsWith('/payments/' + paymentId)) return Response.json(captured);
    if (url.endsWith('/payments/' + paymentId + '/refund')) {
      attempts.push([options.headers['X-Refund-Idempotency'], options.body]);
      return attempts.length === 1
        ? Response.json({}, { status: 503 })
        : Response.json(gatewayRefund);
    }
    throw Error('Unexpected provider request');
  };
  async function webhook(event, entity, eventId = randomUUID(), expected = 200) {
    const key = event.split('.')[0];
    const raw = JSON.stringify({ event, payload: { [key]: { entity } } }, null, 2);
    const signed = createHmac('sha256', env.payment.webhookSecret).update(raw).digest('hex');
    await request(app)
      .post('/api/payments/webhook')
      .type('json')
      .set('x-razorpay-event-id', eventId)
      .set('x-razorpay-signature', signed)
      .send(raw)
      .expect(expected);
  }
  const signature = createHmac('sha256', env.payment.keySecret)
    .update(orderId + '|' + paymentId)
    .digest('hex');
  const deposit = {
    bookingId,
    paymentPurpose: 'BookingDeposit',
    amount: 5000,
    idempotencyKey: 'deposit-' + bookingId,
  };
  await call(peer, 'post', 'payments/orders', deposit, 404);
  await call(user, 'post', 'payments/orders', { ...deposit, amount: 50 }, 409);
  await call(user, 'post', 'payments/orders', { ...deposit, amount: 5000.001 }, 400);
  const created = await call(user, 'post', 'payments/orders', deposit, 201);
  const retry = await call(
    user,
    'post',
    'payments/orders',
    { ...deposit, idempotencyKey: randomUUID() },
    200
  );
  assert.equal(created.orderId, orderId);
  assert.equal(retry.paymentId, created.paymentId);
  assert.equal(ordersCreated, 1);
  await call(peer, 'post', 'payments/verify', { orderId, paymentId, signature }, 403);
  await webhook('payment.captured', { ...captured, amount: 100 }, randomUUID(), 409);
  const eventId = randomUUID();
  await webhook('payment.captured', captured, eventId);
  await webhook('payment.captured', captured, eventId);
  await webhook('payment.failed', {
    ...captured,
    id: randomUUID(),
    status: 'failed',
    captured: false,
  });
  await call(user, 'post', 'payments/verify', { orderId, paymentId, signature });
  await call(user, 'post', 'payments/verify', { orderId, paymentId, signature });
  assert.equal((await call(user, 'get', 'rooms/' + id + '/availability')).available_beds, 0);
  const paid = (await call(user, 'get', 'payments/my')).find((p) => p.booking_id === bookingId);
  const refund = { paymentId: paid.id, amount: paid.amount, reason: 'Rollback test' };
  await call(peer, 'post', 'payments/refunds', refund, 404);
  const first = await call(user, 'post', 'payments/refunds', refund);
  await call(user, 'post', 'payments/refunds', refund, 409);
  await call(manager, 'get', 'payments/admin/refunds', undefined, 403);
  assert.equal((await call(peer, 'get', 'payments/refunds')).length, 0);
  assert.ok((await call(admin, 'get', 'payments/admin/refunds')).some((f) => f.id === first.id));
  const reviewPath = 'payments/admin/refunds/' + first.id + '/review';
  await call(admin, 'patch', reviewPath, { decision: 'Rejected' });
  await call(admin, 'patch', reviewPath, { decision: 'Approved' }, 409);
  const second = await call(user, 'post', 'payments/refunds', refund);
  await call(admin, 'patch', 'payments/admin/refunds/' + second.id + '/review', {
    decision: 'Approved',
  });
  await call(user, 'post', 'payments/refunds', { ...refund, amount: 0.01 }, 409);
  assert.equal(
    (await call(user, 'get', 'payments/refunds')).find((r) => r.id === second.id).status,
    'Approved'
  );
  const dispatchPath = 'payments/admin/refunds/' + second.id + '/dispatch';
  await call(manager, 'post', dispatchPath, {}, 403);
  await call(admin, 'post', dispatchPath, {}, 502);
  await call(admin, 'post', dispatchPath, {});
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0][0], second.id);
  assert.deepEqual(attempts[0], attempts[1]);
  const refundEvent = randomUUID();
  await webhook('refund.processed', { ...gatewayRefund, status: 'processed' }, refundEvent);
  await webhook('refund.processed', { ...gatewayRefund, status: 'processed' }, refundEvent);
  await webhook('refund.created', gatewayRefund);
  assert.equal(
    (await call(user, 'get', 'payments/refunds')).find((f) => f.id === second.id).status,
    'Processed'
  );
  await call(admin, 'post', dispatchPath, {}, 409);
  assert.equal((await call(user, 'get', 'payments/my'))[0].status, 'Refunded');
  await execute('ROLLBACK TO before_payment');
  await execute(
    `INSERT INTO payments (id,user_id,booking_id,payment_purpose,amount,gateway_order_id,status)
    SELECT :1,user_id,id,'BookingDeposit',security_deposit,:2,'Pending' FROM bookings WHERE id=:3`,
    [randomUUID(), orderId, bookingId]
  );
  await execute('UPDATE rooms SET available_beds=0 WHERE id=:1', [id]);
  await webhook('payment.captured', captured);
  await webhook('payment.captured', captured);
  assert.equal((await call(user, 'get', 'payments/refunds')).length, 1);
  assert.ok(
    (await call(admin, 'get', 'payments/admin/events')).some(
      (e) => e.outcome === 'Capacity conflict'
    )
  );
  await execute('ROLLBACK TO before_payment');
  await call(user, 'post', 'bookings/' + bookingId + '/cancel', {});
  await call(admin, 'put', 'rooms/' + id, { securityDeposit: 0 });
  const stay = await call(user, 'post', 'bookings', {
    roomId: id,
    joiningDate: today,
    stayDurationMonths: 6,
    agreementAccepted: true,
  });
  await call(admin, 'patch', 'bookings/admin/' + stay.bookingId + '/review', {
    decision: 'Approved',
  });
  assert.equal((await call(user, 'get', 'rooms/' + id + '/availability')).available_beds, 0);
  await execute('SAVEPOINT before_early_checkin');
  await execute('UPDATE bookings SET joining_date=joining_date+1 WHERE id=:1', [stay.bookingId]);
  const myStay = async () =>
    (await call(user, 'get', 'bookings/my')).find((b) => b.id === stay.bookingId);
  assert.equal((await myStay()).check_in_open, false);
  await call(
    user,
    'post',
    'stay/check-in',
    { bookingId: stay.bookingId, agreementAccepted: true },
    409
  );
  await execute('ROLLBACK TO before_early_checkin');
  assert.equal((await myStay()).check_in_open, true);
  await call(user, 'post', 'stay/check-in', { bookingId: stay.bookingId, agreementAccepted: true });
  await call(user, 'post', 'bookings/' + stay.bookingId + '/cancel', {}, 409);
  const leave = await call(user, 'post', 'leave-requests', {
    bookingId: stay.bookingId,
    leavingDate: '2099-01-01',
    reason: 'Test',
  });
  await call(admin, 'patch', 'admin/leave-requests/' + leave.id, {
    status: 'Approved',
    notes: 'Test',
  });
  const emergency = await call(user, 'post', 'stay/emergency-leave', {
    bookingId: stay.bookingId,
    expectedLeavingDate: '2099-01-01',
    emergencyReason: 'Test',
  });
  await call(admin, 'patch', 'admin/emergency-requests/' + emergency.id + '/review', {
    status: 'Rejected',
  });
  await execute('SAVEPOINT before_replacement');
  const replacement = await call(user, 'post', 'replacements', {
    expectedLeavingDate: '2099-01-01',
    reason: 'Test',
  });
  const workflow = 'replacements/' + replacement.id;
  const review = 'replacements/admin/' + replacement.id;
  await call(admin, 'patch', review + '/review', { decision: 'Approved' });
  await call(peer, 'get', workflow + '/candidates', undefined, 403);
  const candidates = await call(user, 'get', workflow + '/candidates');
  assert.ok(candidates.some((c) => c.userId === partner.id));
  await call(user, 'post', workflow + '/invite', {
    candidateUserId: partner.id,
    compatibilityScore: 85,
  });
  await call(peer, 'patch', workflow + '/candidate-respond', { decision: 'Accepted' });
  await call(admin, 'post', review + '/finalize', {});
  assert.equal((await call(peer, 'get', 'stay/current')).length, 1);
  await execute('ROLLBACK TO before_replacement');
  const checkout = await call(user, 'post', 'stay/check-out', {
    bookingId: stay.bookingId,
    requestedLeavingDate: '2099-01-01',
  });
  const finish = 'stay/admin/check-out/' + checkout.id + '/complete';
  await call(admin, 'patch', finish, { decision: 'Completed' });
  await call(admin, 'patch', finish, { decision: 'Completed' }, 409);
  await call(user, 'post', 'reviews', {
    bookingId: stay.bookingId,
    writtenFeedback: 'Test',
    overallRating: 4,
    communicationRating: 4,
    cleanlinessRating: 4,
    responsibilityRating: 4,
  });
  await call(admin, 'delete', 'rooms/' + id);
  await call(user, 'get', 'rooms/' + id, undefined, 404);
  await call(admin, 'put', 'rooms/' + id, { availabilityStatus: 'Available' }, 404);
  assert.equal((await call(user, 'get', 'rooms/' + id + '/availability')).isAvailable, false);
  const blocked = once(receiver, 'chat:blocked', { signal: AbortSignal.timeout(5000) });
  await call(user, 'post', 'roommates/block', { targetUserId: partner.id });
  await blocked;
  assert.equal(
    await caller.timeout(3000).emitWithAck('webrtc:signal', { matchId, signal: { type: 'offer' } }),
    false
  );
  const signedOut = once(receiver, 'disconnect', { signal: AbortSignal.timeout(5000) });
  await call(peer, 'post', 'auth/logout', {});
  await signedOut;
  await call(user, 'get', 'chat/' + matchId + '/messages', undefined, 403);
  await call(user, 'delete', 'auth/sessions');
  const refreshed = await user.post('/api/auth/refresh').send({}).expect(200);
  assert.ok(refreshed.headers['set-cookie'].every((cookie) => !/Max-Age=|Expires=/i.test(cookie)));
  await request(app)
    .post('/api/auth/refresh')
    .set('Cookie', credentials.get(user))
    .send({})
    .expect(401);
  await call(user, 'post', 'auth/logout', {});
  console.log(
    'Oracle sessions, private document review, inbox isolation, refund review, role checks, room CRUD, bookings, matches, stays and replacements passed.'
  );
} finally {
  for (const socket of clients) socket.disconnect();
  await new Promise((resolve) => realtime.close(resolve));
  globalThis.fetch = originalFetch;
  await db.rollback();
  await db.close();
  await closePool();
  const vault = join(scratch, 'uploads', 'private_vault');
  for (const file of readdirSync(vault)) {
    if (/^DOC-[0-9A-F]{8}\.enc$/.test(file)) unlinkSync(join(vault, file));
  }
  rmdirSync(vault);
  const publicDir = join(scratch, 'uploads', 'public');
  if (existsSync(publicDir)) rmdirSync(publicDir);
  rmdirSync(join(scratch, 'uploads'));
  rmdirSync(scratch);
}
