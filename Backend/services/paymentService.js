import crypto from 'crypto';
import { env } from '../config/environment.js';

export function isPaymentGatewayConfigured() {
  return Boolean(env.payment.keyId && env.payment.keySecret);
}

export async function createGatewayOrder({ amountInr, receiptId, notes = {} }) {
  if (!isPaymentGatewayConfigured()) {
    return {
      configured: false,
      orderId: null,
      message: 'Payment gateway credentials (PAYMENT_GATEWAY_KEY, PAYMENT_GATEWAY_SECRET) are not configured.',
    };
  }

  const auth = Buffer.from(`${env.payment.keyId}:${env.payment.keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      amount: Math.round(Number(amountInr) * 100), // paise
      currency: 'INR',
      receipt: receiptId,
      notes,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.description || 'Failed to create payment gateway order.');
  }

  return {
    configured: true,
    orderId: data.id,
    amount: data.amount,
    currency: data.currency,
    keyId: env.payment.keyId,
  };
}

export function verifyGatewaySignature({ orderId, paymentId, signature }) {
  if (!env.payment.keySecret) return false;
  const expected = crypto
    .createHmac('sha256', env.payment.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return expected === signature;
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!env.payment.webhookSecret || !signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', env.payment.webhookSecret)
    .update(rawBody)
    .digest('hex');
  return expected === signatureHeader;
}
