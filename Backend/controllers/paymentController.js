import { recordAuditLog } from '../services/auditService.js';
import { env } from '../config/environment.js';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction, executeWrite } from '../config/database.js';
import { AppError, sendSuccess } from '../utils/apiResponse.js';
import {
  createGatewayOrder,
  verifyGatewaySignature,
  verifyWebhookSignature,
} from '../services/paymentService.js';
import {
  fetchPayment,
  sandboxRefundsEnabled,
  sendSandboxRefund,
} from '../services/paymentService.js';
import { reconcilePayment, reconcileRefund } from '../services/settlementService.js';

export async function createPaymentOrder(req, res) {
  const { bookingId, replacementRequestId, paymentPurpose, amount, idempotencyKey } = req.body;
  if (
    paymentPurpose !== 'BookingDeposit' ||
    !['number', 'string'].includes(typeof amount) ||
    !/^\d{1,8}(?:\.\d{1,2})?$/.test(String(amount)) ||
    Number(amount) <= 0 ||
    [bookingId, replacementRequestId].some(
      (id) => id != null && (typeof id !== 'string' || !id.trim() || id.length > 40)
    ) ||
    (idempotencyKey != null &&
      (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() || idempotencyKey.length > 100))
  ) {
    throw new AppError(400, 'Invalid payment purpose, amount or reference.');
  }
  if (!bookingId || replacementRequestId)
    throw new AppError(400, 'Deposits require only a booking reference.');
  const result = await withTransaction(async (conn) => {
    const [[booking]] = await conn.execute(
      'SELECT status, security_deposit FROM bookings WHERE id=:1 AND user_id=:2 FOR UPDATE',
      [bookingId, req.user.id]
    );
    if (!booking) throw new AppError(404, 'Booking not found.');
    if (booking.status !== 'Payment Pending' || Number(amount) !== booking.security_deposit)
      throw new AppError(409, 'Refresh the booking to check the deposit due.');
    const [existing] = await conn.execute(
      "SELECT * FROM payments WHERE booking_id=:1 AND payment_purpose='BookingDeposit' AND status='Pending' ORDER BY created_at DESC FETCH FIRST 1 ROWS ONLY",
      [bookingId]
    );
    if (existing.length > 0) {
      const previous = existing[0];
      if (
        previous.user_id !== req.user.id ||
        previous.booking_id !== (bookingId || null) ||
        previous.replacement_request_id !== (replacementRequestId || null) ||
        previous.payment_purpose !== paymentPurpose ||
        previous.amount !== Number(amount)
      ) {
        throw new AppError(409, 'Order key already in use.');
      }
      return [
        200,
        'Existing order.',
        {
          gatewayConfigured: true,
          keyId: env.payment.keyId,
          orderId: previous.gateway_order_id,
          amount: Math.round(previous.amount * 100),
          currency: previous.currency,
          paymentId: previous.id,
        },
      ];
    }

    const paymentId = `PAY-${uuidv4().slice(0, 8).toUpperCase()}`;
    const gatewayOrder = await createGatewayOrder({
      amountInr: Number(amount),
      receiptId: paymentId,
      notes: { userId: req.user.id, bookingId: bookingId || '', purpose: paymentPurpose },
    });

    if (!gatewayOrder.configured) {
      return [
        200,
        'Payment gateway not configured yet.',
        {
          paymentId,
          gatewayConfigured: false,
          message: gatewayOrder.message,
        },
      ];
    }

    await conn.execute(
      `INSERT INTO payments (id, user_id, booking_id, replacement_request_id, payment_purpose, amount, gateway_order_id, idempotency_key, status)
     VALUES (:1, :2, :3, :4, :5, :6, :7, :8, 'Pending')`,
      [
        paymentId,
        req.user.id,
        bookingId || null,
        replacementRequestId || null,
        paymentPurpose,
        Number(amount),
        gatewayOrder.orderId,
        'deposit-' + bookingId,
      ]
    );

    return [
      201,
      'Payment order created.',
      {
        paymentId,
        gatewayConfigured: true,
        ...gatewayOrder,
      },
    ];
  });
  return sendSuccess(res, ...result);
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

  const [local] = await query('SELECT user_id FROM payments WHERE gateway_order_id=:1', [orderId]);
  if (!local) throw new AppError(404, 'Order not found.');
  if (local.user_id !== req.user.id) throw new AppError(403, 'Payment belongs to another account.');
  const entity = await fetchPayment(paymentId);
  if (entity.order_id !== orderId || entity.id !== paymentId)
    throw new AppError(409, 'Payment reference mismatch.');
  const result = await reconcilePayment(
    { id: 'checkout-' + paymentId, kind: 'checkout', providerId: paymentId },
    entity,
    req.user.id
  );
  return sendSuccess(res, 200, 'Payment checked.', result);
}

export async function handlePaymentWebhook(req, res) {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = req.rawBody || Buffer.alloc(0);
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new AppError(400, 'Invalid webhook signature.');
  }
  const kind = req.body.event;
  const id = req.headers['x-razorpay-event-id'];
  if (!id || id.length > 180) throw new AppError(400, 'Missing or invalid event ID.');
  const paymentEvent = ['payment.captured', 'payment.failed'].includes(kind);
  if (!paymentEvent && !['refund.processed', 'refund.failed', 'refund.created'].includes(kind)) {
    return sendSuccess(res, 200, 'Event ignored.');
  }
  const entity = req.body.payload?.[paymentEvent ? 'payment' : 'refund']?.entity;
  const event = { id: 'hook-' + id, kind, providerId: entity?.id };
  if (paymentEvent) await reconcilePayment(event, entity);
  else await reconcileRefund(event, entity);
  return sendSuccess(res, 200, 'Webhook acknowledged.');
}

export async function getMyPayments(req, res) {
  const rows = await query(
    'SELECT id,booking_id,payment_purpose,amount,currency,status,created_at,paid_at FROM payments WHERE user_id = :1 ORDER BY created_at DESC',
    [req.user.id]
  );
  return sendSuccess(res, 200, 'Payment history retrieved.', rows);
}

export async function requestRefund(req, res) {
  const { paymentId, amount, reason } = req.body;
  if (
    typeof paymentId !== 'string' ||
    !paymentId ||
    !/^\d{1,8}(\.\d{1,2})?$/.test(String(amount)) ||
    Number(amount) <= 0 ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 2000
  ) {
    throw new AppError(
      400,
      'Provide a payment, a positive refund amount with at most two decimals, and a reason.'
    );
  }
  const refundId = 'RFD-' + uuidv4().slice(0, 8).toUpperCase();
  await withTransaction(async (conn) => {
    // Serialize requests against the same payment before reading the reserved total.
    const [rows] = await conn.execute(
      "SELECT amount FROM payments WHERE id=:1 AND user_id=:2 AND status='Paid' FOR UPDATE",
      [paymentId, req.user.id]
    );
    if (!rows.length) throw new AppError(404, 'Eligible paid payment record not found.');
    const [reserved] = await conn.execute(
      "SELECT NVL(SUM(amount),0) AS total FROM refunds WHERE payment_id=:1 AND status<>'Rejected'",
      [paymentId]
    );
    if (
      Math.round(Number(amount) * 100) + Math.round(reserved[0].total * 100) >
      Math.round(rows[0].amount * 100)
    ) {
      throw new AppError(409, 'The requested amount exceeds the remaining refundable balance.');
    }
    await conn.execute(
      'INSERT INTO refunds (id,payment_id,user_id,amount,reason) VALUES (:1,:2,:3,:4,:5)',
      [refundId, paymentId, req.user.id, Number(amount), reason.trim()]
    );
  });
  return sendSuccess(res, 201, 'Refund request submitted.', { id: refundId, status: 'Requested' });
}

export async function listRefunds(req, res) {
  const all = req.user.role === 'superadmin' && req.path === '/admin/refunds';
  const rows = await query(
    `SELECT f.id, f.payment_id, f.amount, f.reason, f.status, f.created_at,
    p.booking_id, p.payment_purpose, p.amount AS paid_amount, u.full_name, d.state AS dispatch_state, d.attempts
    FROM refunds f JOIN payments p ON p.id=f.payment_id JOIN users u ON u.id=f.user_id LEFT JOIN refund_dispatches d ON d.refund_id=f.id
    ${all ? '' : 'WHERE f.user_id=:1'}
    ORDER BY CASE WHEN f.status='Requested' THEN 0 ELSE 1 END, f.created_at DESC`,
    all ? [] : [req.user.id]
  );
  return sendSuccess(
    res,
    200,
    'Refunds retrieved.',
    rows.map((row) => ({ ...row, canDispatch: all && sandboxRefundsEnabled() }))
  );
}

export async function reviewRefund(req, res) {
  const { decision } = req.body;
  const { refundId } = req.params;
  if (!['Approved', 'Rejected'].includes(decision))
    throw new AppError(400, 'Invalid refund decision.');
  const count = await executeWrite(
    `UPDATE refunds SET status=:1, updated_at=CURRENT_TIMESTAMP
     WHERE id=:2 AND status='Requested' AND user_id<>:3`,
    [decision, refundId, req.user.id]
  );
  if (!count) throw new AppError(409, 'This request is unavailable for review.');
  await recordAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'Refund ' + decision,
    target: refundId,
  });
  return sendSuccess(res, 200, 'Review saved. No funds were transferred.', { status: decision });
}

export async function dispatchRefund(req, res) {
  if (!sandboxRefundsEnabled()) throw new AppError(503, 'Sandbox refunds are disabled.');
  const { refundId } = req.params;
  const refund = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT f.*,p.gateway_payment_id FROM refunds f JOIN payments p ON p.id=f.payment_id
      WHERE f.id=:1 FOR UPDATE OF f.status`,
      [refundId]
    );
    const row = rows[0];
    if (
      !row ||
      row.status !== 'Approved' ||
      !row.gateway_payment_id ||
      row.user_id === req.user.id
    ) {
      throw new AppError(409, 'Only approved refunds on captured payments can be submitted.');
    }
    const [dispatches] = await conn.execute(
      `SELECT d.*,
      CASE WHEN updated_at>CURRENT_TIMESTAMP-INTERVAL '1' MINUTE THEN 1 ELSE 0 END AS recent
      FROM refund_dispatches d WHERE refund_id=:1 FOR UPDATE`,
      [refundId]
    );
    const current = dispatches[0];
    if (current?.state === 'Sending' && current.recent)
      throw new AppError(409, 'Dispatch in progress.');
    if (current) {
      await conn.execute(
        "UPDATE refund_dispatches SET state=CASE WHEN state='Failed' THEN state ELSE 'Sending' END,attempts=attempts+1,updated_at=CURRENT_TIMESTAMP WHERE refund_id=:1",
        [refundId]
      );
    } else {
      await conn.execute(
        "INSERT INTO refund_dispatches (refund_id,requested_by,state) VALUES (:1,:2,'Sending')",
        [refundId, req.user.id]
      );
    }
    return { ...row, gateway_refund_id: current?.gateway_refund_id };
  });
  try {
    const entity = await sendSandboxRefund(refund);
    if (
      !entity.id ||
      (refund.gateway_refund_id && entity.id !== refund.gateway_refund_id) ||
      entity.payment_id !== refund.gateway_payment_id ||
      entity.amount !== Math.round(refund.amount * 100)
    ) {
      throw new AppError(502, 'Provider refund mismatch.');
    }
    const result = await reconcileRefund(
      { id: 'dispatch-' + uuidv4(), kind: 'sandbox', providerId: entity.id },
      { ...entity, notes: { refundId } }
    );
    return sendSuccess(res, 200, 'Sandbox refund checked.', result);
  } catch (err) {
    await executeWrite(
      "UPDATE refund_dispatches SET state='Retry',updated_at=CURRENT_TIMESTAMP WHERE refund_id=:1 AND state='Sending'",
      [refundId]
    );
    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'Sandbox refund retry required',
      target: refundId,
    });
    throw err;
  }
}

export async function listPaymentEvents(_req, res) {
  const rows =
    await query(`SELECT event_id, event_kind, provider_id, payment_id, refund_id, outcome, created_at
    FROM payment_events ORDER BY created_at DESC FETCH FIRST 200 ROWS ONLY`);
  return sendSuccess(res, 200, 'Payment history retrieved.', rows);
}
