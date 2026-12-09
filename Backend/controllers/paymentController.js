import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import {
  createGatewayOrder,
  verifyGatewaySignature,
  verifyWebhookSignature,
} from '../services/paymentService.js';
import { createNotification } from '../services/notificationService.js';

export async function createPaymentOrder(req, res) {
  const { bookingId, replacementRequestId, paymentPurpose, amount, idempotencyKey } = req.body;
  if (!paymentPurpose || !amount || Number(amount) <= 0) {
    throw new AppError(400, 'Valid paymentPurpose and positive amount are required.');
  }

  if (idempotencyKey) {
    const existing = await query('SELECT * FROM payments WHERE idempotency_key = :1 FETCH FIRST 1 ROWS ONLY', [
      idempotencyKey,
    ]);
    if (existing.length > 0) {
      return sendSuccess(res, 200, 'Existing payment order retrieved (idempotent).', existing[0]);
    }
  }

  const paymentId = `PAY-${uuidv4().slice(0, 8).toUpperCase()}`;
  const gatewayOrder = await createGatewayOrder({
    amountInr: Number(amount),
    receiptId: paymentId,
    notes: { userId: req.user.id, bookingId: bookingId || '', purpose: paymentPurpose },
  });

  if (!gatewayOrder.configured) {
    return sendSuccess(res, 200, 'Payment gateway not configured yet.', {
      paymentId,
      gatewayConfigured: false,
      message: gatewayOrder.message,
    });
  }

  await query(
    `INSERT INTO payments (id, user_id, booking_id, replacement_request_id, payment_purpose, amount, gateway_order_id, idempotency_key, status)
     VALUES (:1, :2, :3, :4, :5, :6, :7, :8, 'Pending')`,
    [paymentId, req.user.id, bookingId || null, replacementRequestId || null, paymentPurpose, Number(amount), gatewayOrder.orderId, idempotencyKey || null]
  );

  return sendSuccess(res, 201, 'Payment order created.', {
    paymentId,
    gatewayConfigured: true,
    ...gatewayOrder,
  });
}

export async function verifyPayment(req, res) {
  const { orderId, paymentId, signature } = req.body;
  if (!orderId || !paymentId || !signature) {
    throw new AppError(400, 'orderId, paymentId, and signature are required.');
  }

  const valid = verifyGatewaySignature({ orderId, paymentId, signature });
  if (!valid) {
    throw new AppError(400, 'Invalid payment signature. Verification failed.');
  }

  let updatedPayment = null;
  await withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT * FROM payments WHERE gateway_order_id = :1 FOR UPDATE', [orderId]);
    if (rows.length === 0) throw new AppError(404, 'Payment order not found.');
    const p = rows[0];
    if (p.status === 'Paid') {
      updatedPayment = p;
      return;
    }

    await conn.execute(
      "UPDATE payments SET gateway_payment_id = :1, gateway_signature = :2, status = 'Paid', paid_at = CURRENT_TIMESTAMP WHERE id = :3",
      [paymentId, signature, p.id]
    );

    if (p.booking_id) {
      const [bkgRows] = await conn.execute('SELECT room_id, status FROM bookings WHERE id = :1 FOR UPDATE', [
        p.booking_id,
      ]);
      if (bkgRows.length > 0 && bkgRows[0].status !== 'Confirmed') {
        await conn.execute("UPDATE bookings SET status = 'Confirmed' WHERE id = :1", [p.booking_id]);
        await conn.execute(
          `UPDATE rooms
           SET available_beds = GREATEST(0, available_beds - 1),
               availability_status = CASE WHEN available_beds - 1 <= 0 THEN 'Fully Occupied' ELSE 'Available' END
           WHERE id = :1`,
          [bkgRows[0].room_id]
        );
      }
    }

    updatedPayment = { ...p, status: 'Paid', gateway_payment_id: paymentId };
  });

  await createNotification({
    userId: updatedPayment.user_id,
    targetRole: 'user',
    category: 'Payment',
    title: 'Payment Verified & Confirmed',
    message: `Payment of ₹${updatedPayment.amount} (${updatedPayment.payment_purpose}) succeeded.`,
    actionTab: 'my-bookings',
  });

  return sendSuccess(res, 200, 'Payment verified and recorded.', updatedPayment);
}

export async function handlePaymentWebhook(req, res) {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = JSON.stringify(req.body);
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new AppError(400, 'Invalid webhook signature.');
  }
  return sendSuccess(res, 200, 'Webhook acknowledged.');
}

export async function getMyPayments(req, res) {
  const rows = await query('SELECT * FROM payments WHERE user_id = :1 ORDER BY created_at DESC', [req.user.id]);
  return sendSuccess(res, 200, 'Payment history retrieved.', rows);
}

export async function requestRefund(req, res) {
  const { paymentId, amount, reason } = req.body;
  if (!paymentId || !amount) throw new AppError(400, 'paymentId and amount are required.');

  const payments = await query(
    "SELECT * FROM payments WHERE id = :1 AND user_id = :2 AND status = 'Paid' FETCH FIRST 1 ROWS ONLY",
    [paymentId, req.user.id]
  );
  if (payments.length === 0) throw new AppError(404, 'Eligible paid payment record not found.');

  const refundId = `RFD-${uuidv4().slice(0, 8).toUpperCase()}`;
  await query('INSERT INTO refunds (id, payment_id, user_id, amount, reason) VALUES (:1, :2, :3, :4, :5)', [
    refundId,
    paymentId,
    req.user.id,
    Number(amount),
    reason || null,
  ]);

  return sendSuccess(res, 201, 'Refund request submitted.', { id: refundId, status: 'Requested' });
}
