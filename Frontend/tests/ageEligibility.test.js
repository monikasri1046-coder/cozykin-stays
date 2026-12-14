import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateExactAge, isEligibleAge } from '../src/services/ageEligibility.js';

test('eligibility starts at 18 and ends on the 41st birthday', () => {
  const today = new Date(2026, 5, 15);
  for (const [dob, expected] of [
    ['2008-06-16', false],
    ['2008-06-15', true],
    ['1995-06-15', true],
    ['1986-06-15', true],
    ['1985-06-16', true],
    ['1985-06-15', false],
    ['1995-02-30', false],
    ['2027-06-15', false],
  ]) {
    assert.equal(isEligibleAge(calculateExactAge(dob, today).age), expected, dob);
  }
});
