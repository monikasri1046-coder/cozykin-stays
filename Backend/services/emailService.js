import nodemailer from 'nodemailer';
import { env } from '../config/environment.js';

let transporter = null;

export function isEmailConfigured() {
  return Boolean(
    env.email.brevoApiKey || (env.email.host && env.email.user && env.email.password)
  );
}

// Hosts such as Render's free plan block SMTP ports, so this path sends over HTTPS instead.
export async function sendWithBrevo({ to, subject, text, html }, config = env.email, send = fetch) {
  const [, name, email] = config.from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/) || [
    null,
    'Cozykin Stays',
    config.from.trim(),
  ];
  const response = await send('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: { 'api-key': config.brevoApiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: name || 'Cozykin Stays', email },
      to: [{ email: to }],
      subject,
      textContent: text,
      ...(html ? { htmlContent: html } : {}),
    }),
  });
  if (!response.ok) {
    console.warn('Brevo email failed', response.status);
    throw Error('Email provider returned HTTP ' + response.status);
  }
  return { delivered: true, messageId: (await response.json()).messageId };
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.email.host,
      port: env.email.port,
      secure: env.email.port === 465,
      auth: {
        user: env.email.user,
        pass: env.email.password,
      },
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  if (env.email.brevoApiKey) return sendWithBrevo({ to, subject, text, html });
  const mailer = getTransporter();
  if (!mailer) {
    return {
      delivered: false,
      reason: 'SMTP credentials (EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD) are not configured.',
    };
  }

  const info = await mailer.sendMail({
    from: env.email.from,
    to,
    subject,
    text,
    html,
  });

  return {
    delivered: true,
    messageId: info.messageId,
  };
}
