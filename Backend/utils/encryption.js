import crypto from 'crypto';
import fs from 'fs';
import { env } from '../config/environment.js';

function getAesKey() {
  return crypto.createHash('sha256').update(env.fileEncryptionKey).digest();
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function normalizeEmail(email) {
  if (!email || typeof email !== 'string') return '';
  const trimmed = email.trim().toLowerCase();
  const [local, domain] = trimmed.split('@');
  if (!local || !domain) return trimmed;
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const plusIdx = local.indexOf('+');
    const base = (plusIdx >= 0 ? local.slice(0, plusIdx) : local).replace(/\./g, '');
    return `${base}@gmail.com`;
  }
  return `${local}@${domain}`;
}

export function normalizeIndianMobile(mobile) {
  if (!mobile || typeof mobile !== 'string') return '';
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(-10);
}

export function hashIdentityReference(docType, docNumber) {
  const raw = `${String(docType || '').toUpperCase()}:${String(docNumber || '').replace(/\s+/g, '').toUpperCase()}`;
  return sha256(raw);
}

export function maskEmail(email) {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || ''}***@${domain}`;
  return `${local.slice(0, 3)}****@${domain}`;
}

export function maskMobile(mobile) {
  const digits = normalizeIndianMobile(mobile);
  return digits.length >= 4 ? `******${digits.slice(-4)}` : '******';
}

export function encryptBufferToFile(buffer, destPath) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  fs.writeFileSync(destPath, encrypted);
  return {
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
  };
}

export function decryptFileToBuffer(filePath, ivHex, authTagHex) {
  const encrypted = fs.readFileSync(filePath);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

export function generateNumericOtp(length = 6) {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return String(crypto.randomInt(min, max + 1));
}
