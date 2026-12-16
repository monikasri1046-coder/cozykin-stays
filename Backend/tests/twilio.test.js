import test from 'node:test';
import assert from 'node:assert/strict';
import { sendTwilioOtp, turnServers } from '../services/twilio.js';
test('Verify keeps the trial error code without leaking provider text', async () => {
  const { startVerification } = await import('../services/twilio.js');
  const { mobileVerificationError } = await import('../controllers/authController.js');
  const options = { ...env, TWILIO_VERIFY_SERVICE_SID: 'VA' + 'a'.repeat(32) };
  await assert.rejects(
    startVerification('+919999999999', options, async () =>
      Response.json({ code: 21608, message: 'private number' }, { status: 403 })
    ),
    (error) => {
      assert.equal(error.providerCode, 21608);
      assert.match(mobileVerificationError(error).message, /approval/);
      assert.doesNotMatch(error.message, /private number/);
      return true;
    }
  );
});
const env = {
  TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
  TWILIO_API_KEY: 'SK' + 'b'.repeat(32),
  TWILIO_API_SECRET: 'example',
  TWILIO_FROM_NUMBER: '+12025550123',
};
test('SMS sends encoded number and requires provider acceptance', async () => {
  const send = async (url, opts) => {
    assert.ok(url.endsWith('/Messages.json'));
    assert.equal(opts.body.get('To'), '+919999999999');
    assert.ok(opts.body.get('Body').includes('012345'));
    assert.equal(opts.redirect, 'error');
    return Response.json({ sid: 'SM1', status: 'queued' });
  };
  assert.equal(await sendTwilioOtp('+919999999999', '012345', env, send), true);
  assert.equal(
    await sendTwilioOtp('+919999999999', '012345', env, async () =>
      Response.json({ sid: 'SM1', status: 'failed' })
    ),
    false
  );
  await assert.rejects(
    sendTwilioOtp('+919999999999', '012345', env, async () => new Response(null, { status: 401 }))
  );
});
test('TURN is opt-in and only returns temporary ICE fields', async () => {
  assert.deepEqual(await turnServers(env, () => assert.fail()), []);
  const server = { url: 'turn:example.test', username: 'temporary', credential: 'temporary' };
  const actual = await turnServers({ ...env, ENABLE_TWILIO_TURN: 'true' }, async (url, opts) => {
    assert.ok(url.endsWith('/Tokens.json'));
    assert.equal(opts.body.get('Ttl'), '3600');
    return Response.json({
      account_sid: 'private',
      ice_servers: [server, { url: 'stun:example.test' }],
    });
  });
  assert.deepEqual(actual, [{ urls: server.url, username: 'temporary', credential: 'temporary' }]);
});

test('dedicated TURN credentials stay separate and incomplete pairs never fall back', async () => {
  const key = 'SK' + 'c'.repeat(32);
  const options = { ...env, ENABLE_TWILIO_TURN: 'true', TWILIO_TURN_API_KEY: key };
  await assert.rejects(
    turnServers(options, () => assert.fail()),
    /incomplete/
  );
  options.TWILIO_TURN_API_SECRET = 'only-turn';
  await turnServers(options, async (_, { headers }) => {
    assert.equal(
      headers.Authorization,
      'Basic ' + Buffer.from(key + ':only-turn').toString('base64')
    );
    return Response.json({
      ice_servers: [{ url: 'turn:example.test', username: 'u', credential: 'p' }],
    });
  });
  await sendTwilioOtp('+919999999999', '012345', options, async (_, { headers }) => {
    assert.equal(
      headers.Authorization,
      'Basic ' + Buffer.from(env.TWILIO_API_KEY + ':example').toString('base64')
    );
    return Response.json({ sid: 'SM1', status: 'queued' });
  });
});

test('Verify binds approval to the issued SID and phone', async () => {
  const { startVerification, checkVerification } = await import('../services/twilio.js');
  const options = { ...env, TWILIO_VERIFY_SERVICE_SID: 'VA' + 'a'.repeat(32) };
  const to = '+919999999999',
    sid = 'VE' + 'a'.repeat(32);
  assert.equal(
    await startVerification(to, options, async (url, opts) => {
      assert.ok(url.endsWith('/Verifications'));
      assert.equal(opts.body.get('To'), to);
      return Response.json({ sid, to, status: 'pending' });
    }),
    sid
  );
  const approved = async (url, opts) => {
    assert.equal(opts.body.get('VerificationSid'), sid);
    return Response.json({ sid, to, status: 'approved' });
  };
  assert.equal(await checkVerification(sid, to, '012345', options, approved), true);
  assert.equal(await checkVerification(sid, '+919999999998', '012345', options, approved), false);
  assert.equal(
    await checkVerification(
      sid,
      to,
      '012345',
      options,
      async () => new Response(null, { status: 404 })
    ),
    false
  );
});
