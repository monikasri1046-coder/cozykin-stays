import { AppError } from '../utils/apiResponse.js';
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
      message:
        'Payment gateway credentials (PAYMENT_GATEWAY_KEY, PAYMENT_GATEWAY_SECRET) are not configured.',
    };
  }

  const auth = Buffer.from(`${env.payment.keyId}:${env.payment.keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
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
  if (
    !response.ok ||
    !data?.id ||
    data.currency !== 'INR' ||
    data.amount !== Math.round(Number(amountInr) * 100)
  ) {
    throw new AppError(502, 'Payment provider could not confirm the order. Please retry.');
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
  return matchesSignature(expected, signature);
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!env.payment.webhookSecret || !signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', env.payment.webhookSecret)
    .update(rawBody)
    .digest('hex');
  return matchesSignature(expected, signatureHeader);
}

function matchesSignature(expected, actual) {
  return (
    typeof actual === 'string' &&
    /^[a-f0-9]{64}$/i.test(actual) &&
    crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))
  );
}

async function gatewayRequest(path, options = {}) {
  if (!isPaymentGatewayConfigured()) throw new AppError(503, 'Payment provider unavailable.');
  const auth = Buffer.from(env.payment.keyId + ':' + env.payment.keySecret).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/' + path, {
    ...options,
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: 'Basic ' + auth,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  if (!response.ok) throw new AppError(502, 'Payment provider returned HTTP ' + response.status);
  return response.json();
}

export function fetchPayment(id) {
  return gatewayRequest('payments/' + encodeURIComponent(id));
}

export function sandboxRefundsEnabled() {
  return (
    !env.isProd &&
    isPaymentGatewayConfigured() &&
    env.payment.keyId.startsWith('rzp_test_') &&
    process.env.ENABLE_SANDBOX_REFUNDS === 'true'
  );
}

export function sendSandboxRefund(refund) {
  if (!sandboxRefundsEnabled()) throw new AppError(503, 'Sandbox refunds are disabled.');
  if (refund.gateway_refund_id)
    return gatewayRequest('refunds/' + encodeURIComponent(refund.gateway_refund_id));
  return gatewayRequest('payments/' + encodeURIComponent(refund.gateway_payment_id) + '/refund', {
    method: 'POST',
    headers: { 'X-Refund-Idempotency': refund.id },
    body: JSON.stringify({
      amount: Math.round(refund.amount * 100),
      speed: 'normal',
      receipt: refund.id,
      notes: { refundId: refund.id },
    }),
  });
}
