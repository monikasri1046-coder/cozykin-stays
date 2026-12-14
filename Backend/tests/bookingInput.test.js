import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBooking } from '../controllers/bookingController.js';

test('invalid booking dates and durations fail before Oracle is called', async () => {
  const body = {
    roomId: 'test',
    joiningDate: '2099-01-01',
    stayDurationMonths: 3,
    agreementAccepted: true,
  };
  for (const joiningDate of ['2000-01-01', '2099-02-29', '01/01/2099']) {
    await assert.rejects(createBooking({ body: { ...body, joiningDate } }), /joining date/i);
  }
  for (const stayDurationMonths of [true, [3], -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(createBooking({ body: { ...body, stayDurationMonths } }), /whole months/);
  }
});
