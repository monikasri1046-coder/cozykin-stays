import { eligible } from '../services/eligibility.js';
import { randomUUID } from 'node:crypto';
import { withTransaction } from '../config/database.js';
import { AppError } from '../utils/apiResponse.js';
import { createNotification } from './notificationService.js';

const paise = (value) => Math.round(value * 100);

async function record(conn, event, paymentId, outcome, refundId = null) {
  await conn.execute(
    `INSERT INTO payment_events
    (event_id,event_kind,provider_id,payment_id,refund_id,outcome) VALUES (:1,:2,:3,:4,:5,:6)`,
    [event.id, event.kind, event.providerId, paymentId, refundId, outcome]
  );
}

async function prior(conn, event) {
  const [rows] = await conn.execute('SELECT * FROM payment_events WHERE event_id=:1', [event.id]);
  if (
    rows.length &&
    (rows[0].provider_id !== event.providerId || rows[0].event_kind !== event.kind)
  ) {
    throw new AppError(409, 'Conflicting payment event reference.');
  }
  return rows[0];
}

async function allocate(conn, payment) {
  if (payment.payment_purpose !== 'BookingDeposit') return 'Settled';
  const [bookings] = await conn.execute('SELECT * FROM bookings WHERE id=:1 FOR UPDATE', [
    payment.booking_id,
  ]);
  const booking = bookings[0];
  if (
    booking?.status !== 'Payment Pending' ||
    booking.user_id !== payment.user_id ||
    booking.security_deposit !== payment.amount
  )
    return 'Booking conflict';
  const [rooms] = await conn.execute(
    'SELECT available_beds,availability_status FROM rooms WHERE id=:1 FOR UPDATE',
    [booking.room_id]
  );
  if (
    !(await eligible(conn, booking.user_id, booking.room_id)) ||
    !rooms[0]?.available_beds ||
    rooms[0].availability_status !== 'Available'
  ) {
    await conn.execute(
      "UPDATE bookings SET status='Cancelled', admin_notes='Capacity unavailable. Refund review requested.' WHERE id=:1",
      [booking.id]
    );
    return 'Capacity conflict';
  }
  await conn.execute("UPDATE bookings SET status='Confirmed' WHERE id=:1", [booking.id]);
  await conn.execute(
    `UPDATE rooms SET available_beds=available_beds-1,
    availability_status=CASE WHEN available_beds=1 THEN 'Fully Occupied' ELSE 'Available' END WHERE id=:1`,
    [booking.room_id]
  );
  return 'Settled';
}

export async function reconcilePayment(event, entity, userId) {
  if (!entity?.order_id || !entity.id || entity.id !== event.providerId)
    throw new AppError(400, 'Missing payment reference.');
  const result = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM payments WHERE gateway_order_id=:1 FOR UPDATE',
      [entity.order_id]
    );
    const payment = rows[0];
    if (!payment) throw new AppError(404, 'Order not found.');
    if (userId && userId !== payment.user_id)
      throw new AppError(403, 'Payment belongs to another account.');
    const previous = await prior(conn, event);
    if (previous) return { id: payment.id, status: payment.status, outcome: previous.outcome };
    if (entity.amount !== paise(payment.amount) || entity.currency !== payment.currency) {
      throw new AppError(409, 'Provider amount or currency differs from the order.');
    }
    if (event.kind === 'payment.failed') {
      // A failed attempt may precede a later successful attempt for this order.
      await record(conn, event, payment.id, 'Attempt failed');
      return { id: payment.id, status: payment.status, outcome: 'Attempt failed' };
    }
    if (entity.status !== 'captured' || entity.captured !== true)
      throw new AppError(409, 'Capture pending. Refresh payments before retrying.');
    if (['Paid', 'Refunded'].includes(payment.status)) {
      const [conflicts] = await conn.execute(
        `SELECT outcome FROM payment_events WHERE payment_id=:1
        AND outcome IN ('Booking conflict','Capacity conflict') FETCH FIRST 1 ROWS ONLY`,
        [payment.id]
      );
      const outcome =
        payment.gateway_payment_id !== entity.id
          ? 'Duplicate capture'
          : conflicts[0]?.outcome || 'Already settled';
      await record(conn, event, payment.id, outcome);
      return { id: payment.id, status: payment.status, outcome };
    }
    const outcome = await allocate(conn, payment);
    await conn.execute(
      "UPDATE payments SET gateway_payment_id=:1,status='Paid',paid_at=CURRENT_TIMESTAMP WHERE id=:2",
      [entity.id, payment.id]
    );
    let refundId = null;
    if (outcome !== 'Settled') {
      refundId = 'RFD-' + randomUUID();
      await conn.execute(
        `INSERT INTO refunds (id,payment_id,user_id,amount,reason)
        VALUES (:1,:2,:3,:4,:5)`,
        [refundId, payment.id, payment.user_id, payment.amount, outcome + ' after capture']
      );
    }
    await record(conn, event, payment.id, outcome, refundId);
    return { id: payment.id, status: 'Paid', outcome, recipient: payment.user_id };
  });
  const { recipient, ...summary } = result;
  if (recipient) {
    const settled = summary.outcome === 'Settled';
    await createNotification({
      userId: recipient,
      category: 'Payment',
      title: settled ? 'Payment confirmed' : 'Refund review requested',
      message: settled
        ? 'Payment ' + summary.id + ' was received.'
        : 'Payment was received but no bed could be allocated. See Payments for your refund request.',
      actionTab: 'Payments',
      eventKey: 'settlement-' + summary.id,
    });
  }
  return summary;
}

export async function reconcileRefund(event, entity) {
  const reference = entity?.notes?.refundId || entity?.receipt;
  if (!entity?.id || entity.id !== event.providerId || !entity.payment_id)
    throw new AppError(400, 'Missing refund reference.');
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT f.id, f.amount, f.status, f.payment_id, p.gateway_payment_id,
        d.gateway_refund_id, d.requested_by, d.state
      FROM refunds f JOIN payments p ON p.id=f.payment_id JOIN refund_dispatches d ON d.refund_id=f.id
      WHERE d.gateway_refund_id=:1 OR (d.gateway_refund_id IS NULL AND f.id=:2)
      FOR UPDATE OF f.status,d.state`,
      [entity.id, reference || null]
    );
    const row = rows[0];
    if (
      rows.length !== 1 ||
      (reference && reference !== row.id) ||
      row.gateway_payment_id !== entity.payment_id ||
      paise(row.amount) !== entity.amount ||
      entity.currency !== 'INR'
    )
      throw new AppError(409, 'Refund does not match an existing dispatch.');
    const previous = await prior(conn, event);
    if (previous) return { state: row.state };
    let state = { processed: 'Processed', failed: 'Failed', pending: 'Pending' }[entity.status];
    if (!state) throw new AppError(400, 'Unrecognized refund status.');
    if (row.status === 'Processed' || (row.state === 'Failed' && state === 'Pending'))
      state = row.state;
    await conn.execute(
      'UPDATE refund_dispatches SET state=:1,gateway_refund_id=:2,updated_at=CURRENT_TIMESTAMP WHERE refund_id=:3',
      [state, entity.id, row.id]
    );
    if (state === 'Processed' && row.status === 'Approved') {
      await conn.execute(
        "UPDATE refunds SET status='Processed',processed_by=:1,processed_at=CURRENT_TIMESTAMP WHERE id=:2",
        [row.requested_by, row.id]
      );
      await conn.execute('SELECT id FROM payments WHERE id=:1 FOR UPDATE', [row.payment_id]);
      await conn.execute(
        `UPDATE payments SET status='Refunded' WHERE id=:1 AND amount=
        (SELECT SUM(amount) FROM refunds WHERE payment_id=:2 AND status='Processed')`,
        [row.payment_id, row.payment_id]
      );
    }
    await record(conn, event, row.payment_id, state, row.id);
    return { state };
  });
}
