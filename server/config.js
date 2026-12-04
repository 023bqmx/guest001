import crypto from 'node:crypto';
import path from 'node:path';

const env = process.env;
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

function sessionSecret() {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 32) return env.SESSION_SECRET;
  if (isProd) {
    throw new Error('SESSION_SECRET (อย่างน้อย 32 ตัวอักษร) ต้องตั้งค่าใน Environment Variables เมื่อรันโหมด production');
  }
  if (!isTest) console.warn('[config] ไม่พบ SESSION_SECRET ใช้ค่าสุ่มชั่วคราว (session จะหายเมื่อรีสตาร์ท)');
  return crypto.randomBytes(48).toString('hex');
}

export const config = {
  port: Number(env.PORT || 3000),
  dbPath: env.DB_PATH || path.resolve('data', 'bom.db'),
  sessionSecret: sessionSecret(),
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  // number = hop count (e.g. 2 for Netlify proxy -> Railway edge), otherwise passed to Express as-is
  trustProxy: !env.TRUST_PROXY ? false : /^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY,
  userSessionMinutes: Number(env.USER_SESSION_MINUTES || 15),
  adminSessionMinutes: Number(env.ADMIN_SESSION_MINUTES || 30),
  maxPinAttempts: Number(env.MAX_PIN_ATTEMPTS || 5),
  lockMinutes: Number(env.LOCK_MINUTES || 15),
  bcryptRounds: Number(env.BCRYPT_ROUNDS || (isTest ? 4 : 11)),
  maxTxnSatang: Number(env.MAX_TXN_BAHT || 1_000_000) * 100,
};
