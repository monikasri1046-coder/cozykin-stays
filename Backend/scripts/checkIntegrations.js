import 'dotenv/config';
const provider = process.env.SMS_PROVIDER || 'relay';
const twilio = ['TWILIO_ACCOUNT_SID', 'TWILIO_API_KEY', 'TWILIO_API_SECRET'];
function check(label, keys) {
  const missing = keys.filter((key) => !process.env[key]?.trim());
  console.log(label, missing.length ? 'Missing ' + missing.join(', ') : 'Values present');
}
console.log('Local settings only. No credentials verified or network requests sent.');
check('SMTP', ['EMAIL_HOST', 'EMAIL_PORT', 'EMAIL_USER', 'EMAIL_PASSWORD', 'EMAIL_FROM']);
check('Razorpay', ['PAYMENT_GATEWAY_KEY', 'PAYMENT_GATEWAY_SECRET', 'PAYMENT_WEBHOOK_SECRET']);
if (provider === 'verify') check('Twilio Verify', [...twilio, 'TWILIO_VERIFY_SERVICE_SID']);
else if (provider === 'twilio') check('Twilio SMS', [...twilio, 'TWILIO_FROM_NUMBER']);
else if (provider === 'relay') check('SMS relay', ['SMS_ENDPOINT', 'SMS_TOKEN']);
else console.log('Unknown SMS_PROVIDER');
const turn =
  process.env.TWILIO_TURN_API_KEY || process.env.TWILIO_TURN_API_SECRET
    ? ['TWILIO_ACCOUNT_SID', 'TWILIO_TURN_API_KEY', 'TWILIO_TURN_API_SECRET']
    : twilio;
if (process.env.ENABLE_TWILIO_TURN === 'true') check('Twilio TURN', turn);
else console.log('Twilio TURN disabled');
