import bcrypt from 'bcryptjs';
import { AppError } from './apiResponse.js';

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new AppError(
      400,
      'Use at least 8 characters and at most 72 UTF-8 bytes for the password.'
    );
  }
}

export async function hashPassword(password) {
  validatePassword(password);
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, hash) {
  if (
    typeof password !== 'string' ||
    !password ||
    Buffer.byteLength(password) > 72 ||
    typeof hash !== 'string' ||
    !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash)
  )
    return false;
  return bcrypt.compare(password, hash);
}
