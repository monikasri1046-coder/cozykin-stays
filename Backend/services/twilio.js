async function request(resource, fields, env, send) {
  const { TWILIO_ACCOUNT_SID: account, TWILIO_API_KEY: key, TWILIO_API_SECRET: secret } = env;
  if (!/^AC[a-f0-9]{32}$/i.test(account) || !/^SK[a-f0-9]{32}$/i.test(key) || !secret)
    throw Error('Twilio configuration incomplete');
  const verify = resource === 'Verifications' || resource === 'VerificationCheck';
  if (verify && !/^VA[a-f0-9]{32}$/i.test(env.TWILIO_VERIFY_SERVICE_SID))
    throw Error('Missing Verify service');
  const response = await send(
    verify
      ? 'https://verify.twilio.com/v2/Services/' + env.TWILIO_VERIFY_SERVICE_SID + '/' + resource
      : 'https://api.twilio.com/2010-04-01/Accounts/' + account + '/' + resource + '.json',
    {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64') },
      body: new URLSearchParams(fields),
    }
  );
  if (resource === 'VerificationCheck' && response.status === 404) return { status: 'expired' };
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error('Twilio request failed');
    error.providerCode = Number.isInteger(body?.code) ? body.code : undefined;
    error.httpStatus = response.status;
    throw error;
  }
  return response.json();
}

export async function sendTwilioOtp(to, otp, env = process.env, send = fetch) {
  const From = env.TWILIO_FROM_NUMBER;
  if (!/^\+[1-9]\d{7,14}$/.test(From)) throw Error('Missing SMS sender');
  const result = await request(
    'Messages',
    {
      To: to,
      From,
      Body: 'Your Cozykin Stays verification code is ' + otp + '. Never share this code.',
    },
    env,
    send
  );
  return (
    Boolean(result.sid) &&
    ['accepted', 'queued', 'sending', 'sent', 'delivered'].includes(result.status)
  );
}

export async function turnServers(env = process.env, send = fetch) {
  if (env.ENABLE_TWILIO_TURN !== 'true') return [];
  const credentials =
    env.TWILIO_TURN_API_KEY || env.TWILIO_TURN_API_SECRET
      ? {
          TWILIO_ACCOUNT_SID: env.TWILIO_ACCOUNT_SID,
          TWILIO_API_KEY: env.TWILIO_TURN_API_KEY,
          TWILIO_API_SECRET: env.TWILIO_TURN_API_SECRET,
        }
      : env;
  const result = await request('Tokens', { Ttl: '3600' }, credentials, send);
  const servers = result.ice_servers
    .filter((s) => /^turns?:/.test(s.urls || s.url) && s.username && s.credential)
    .map(({ urls, url, username, credential }) => ({ urls: urls || url, username, credential }));
  if (!servers.length) throw Error('No TURN servers available');
  return servers;
}

export async function startVerification(to, env = process.env, send = fetch) {
  const result = await request('Verifications', { To: to, Channel: 'sms' }, env, send);
  if (result.status !== 'pending' || !/^VE[a-f0-9]{32}$/i.test(result.sid) || result.to !== to)
    throw Error('Verification unavailable');
  return result.sid;
}
export async function checkVerification(sid, to, code, env = process.env, send = fetch) {
  const result = await request(
    'VerificationCheck',
    { VerificationSid: sid, Code: code },
    env,
    send
  );
  return result.status === 'approved' && result.sid === sid && result.to === to;
}
