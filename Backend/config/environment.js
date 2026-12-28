import dotenv from 'dotenv';
import { oracleProfile } from './oracleProfile.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  oracle: {
    ...oracleProfile(process.env),
    poolMin: Number(process.env.ORACLE_POOL_MIN) || 2,
    poolMax: Number(process.env.ORACLE_POOL_MAX) || 10,
    poolIncrement: Number(process.env.ORACLE_POOL_INCREMENT) || 1,
    clientLibDir: process.env.ORACLE_CLIENT_LIB_DIR || '',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev_only_change_access_secret_32chars',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_only_change_refresh_secret_32chars',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  email: {
    host: process.env.EMAIL_HOST || '',
    port: Number(process.env.EMAIL_PORT) || 587,
    user: process.env.EMAIL_USER || '',
    password: process.env.EMAIL_PASSWORD || '',
    brevoApiKey: process.env.BREVO_API_KEY || '',
    from: process.env.EMAIL_FROM || 'Cozykin Stays <no-reply@cozykinstays.com>',
  },
  payment: {
    keyId: process.env.PAYMENT_GATEWAY_KEY || '',
    keySecret: process.env.PAYMENT_GATEWAY_SECRET || '',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || '',
  },
  fileEncryptionKey: process.env.FILE_ENCRYPTION_KEY || 'cozykin_dev_encryption_key_32chr',
  superAdminBootstrap: {
    name: process.env.SUPER_ADMIN_NAME || 'Cozykin Super Admin',
    email: process.env.SUPER_ADMIN_EMAIL || '',
    mobile: process.env.SUPER_ADMIN_MOBILE || '',
    password: process.env.SUPER_ADMIN_PASSWORD || '',
  },
};

env.allowedOrigins = [env.frontendUrl];
if (env.nodeEnv === 'development') {
  env.allowedOrigins.push('http://localhost:5174', 'http://localhost:8081');
}

if (env.isProd) {
  for (const name of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'FILE_ENCRYPTION_KEY']) {
    if (
      !process.env[name] ||
      process.env[name].length < 32 ||
      /dev_only|cozykin_dev|change_me|replace_with/i.test(process.env[name])
    ) {
      throw Error('Configure a unique production secret for ' + name);
    }
  }
  if (env.jwt.accessSecret === env.jwt.refreshSecret)
    throw Error('Use distinct access and refresh secrets.');
}
