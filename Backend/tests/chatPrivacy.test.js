import test from 'node:test';
import assert from 'node:assert/strict';
import { hideMobileNumbers } from '../controllers/chatController.js';

test('chat hides Indian mobile numbers in plain and formatted text', () => {
  assert.equal(
    hideMobileNumbers('Call 9876543210 or +91 87654-32109 after 18:30'),
    'Call [mobile number hidden] or [mobile number hidden] after 18:30'
  );
  assert.equal(
    hideMobileNumbers('Room 712 and booking 198765432101'),
    'Room 712 and booking 198765432101'
  );
  assert.equal(hideMobileNumbers(null), null);
});
