import nodemailer from 'nodemailer';
import { env } from '../config/environment.js';

let transporter = null;

export function isEmailConfigured() {
  return Boolean(env.email.host && env.email.user && env.email.password);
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
