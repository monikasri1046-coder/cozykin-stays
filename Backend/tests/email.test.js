import test from 'node:test';
import assert from 'node:assert/strict';
import { sendWithBrevo } from '../services/emailService.js';

const config = { brevoApiKey: 'test-key', from: 'Cozykin Stays <sender@example.test>' };
const mail = { to: 'resident@example.test', subject: 'Code', text: '123456' };

test('Brevo delivery sends the parsed sender over HTTPS', async () => {
  let call;
  const result = await sendWithBrevo(mail, config, async (url, options) => {
    call = { url, options };
    return { ok: true, json: async () => ({ messageId: 'm1' }) };
  });
  assert.equal(result.delivered, true);
  assert.equal(call.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(call.options.headers['api-key'], 'test-key');
  const body = JSON.parse(call.options.body);
  assert.deepEqual(body.sender, { name: 'Cozykin Stays', email: 'sender@example.test' });
  assert.deepEqual(body.to, [{ email: mail.to }]);
  assert.equal(body.textContent, mail.text);
});

test('Brevo rejection is not reported as delivered', async () => {
  await assert.rejects(sendWithBrevo(mail, config, async () => ({ ok: false, status: 401 })));
});
