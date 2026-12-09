import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  normalizeEmail,
  normalizeIndianMobile,
  hashIdentityReference,
  encryptBufferToFile,
  decryptFileToBuffer,
  generateNumericOtp,
} from '../utils/encryption.js';
import { calculateCompatibilityReport } from '../utils/compatibility.js';

test('normalizeEmail normalizes Gmail dots and plus tags', () => {
  assert.equal(normalizeEmail('John.Doe+cozy@gmail.com'), 'johndoe@gmail.com');
  assert.equal(normalizeEmail('Alice@Outlook.COM '), 'alice@outlook.com');
});

test('normalizeIndianMobile strips +91 and leading 0', () => {
  assert.equal(normalizeIndianMobile('+91 9876543210'), '9876543210');
  assert.equal(normalizeIndianMobile('09876543210'), '9876543210');
});

test('hashIdentityReference produces deterministic SHA-256 hash', () => {
  const h1 = hashIdentityReference('Passport', 'A1234 567');
  const h2 = hashIdentityReference('passport', 'a1234567');
  assert.equal(h1, h2);
  assert.equal(h1.length, 64);
});

test('AES-256-GCM encryptBufferToFile and decryptFileToBuffer round-trip', () => {
  const tmpFile = path.join(os.tmpdir(), `cozykin-test-${Date.now()}.enc`);
  const original = Buffer.from('Sensitive Identity Document Content');
  const { ivHex, authTagHex } = encryptBufferToFile(original, tmpFile);
  const decrypted = decryptFileToBuffer(tmpFile, ivHex, authTagHex);
  fs.unlinkSync(tmpFile);
  assert.equal(decrypted.toString('utf8'), original.toString('utf8'));
});

test('generateNumericOtp generates 6-digit string', () => {
  const otp = generateNumericOtp(6);
  assert.match(otp, /^\d{6}$/);
});

test('calculateCompatibilityReport scores overlapping vs conflicting profiles accurately', () => {
  const userA = {
    minBudget: 8000,
    maxBudget: 12000,
    sleepingTime: '23:00',
    wakeUpTime: '07:00',
    cleanliness: 'Very Clean',
    foodHabits: 'Vegetarian',
    smokingPreference: 'Non-Smoker',
    workSchedule: 'Student Schedule',
    noisePreference: 'Quiet Environment',
  };
  const compatibleB = { ...userA, minBudget: 9000, maxBudget: 12000 };
  const conflictC = {
    minBudget: 20000,
    maxBudget: 25000,
    sleepingTime: '03:00',
    wakeUpTime: '11:00',
    cleanliness: 'Flexible',
    foodHabits: 'Non-Vegetarian',
    smokingPreference: 'Smoker',
    workSchedule: 'Night Shift',
    noisePreference: 'Moderate Noise',
  };

  const high = calculateCompatibilityReport(userA, compatibleB);
  const low = calculateCompatibilityReport(userA, conflictC);

  assert.ok(high.compatibilityPercentage >= 85);
  assert.equal(high.eligibleForRequest, true);
  assert.equal(low.breakdown.budget, 0);
  assert.equal(low.breakdown.smoking, 0);
  assert.equal(low.eligibleForRequest, false);
});
