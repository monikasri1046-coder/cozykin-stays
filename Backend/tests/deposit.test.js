import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentOrder } from '../controllers/paymentController.js';

test('orders require a booking deposit with no replacement reference', async () => {
  for (const paymentPurpose of ['MonthlyRent', 'Settlement', 'ReplacementFee']) {
    await assert.rejects(
      createPaymentOrder({ body: { paymentPurpose, amount: 1, bookingId: 'b' } }),
      /Invalid payment/
    );
  }
  for (const refs of [{}, { bookingId: 'b', replacementRequestId: 'r' }]) {
    await assert.rejects(
      createPaymentOrder({ body: { paymentPurpose: 'BookingDeposit', amount: 1, ...refs } }),
      /booking reference/
    );
  }
});
