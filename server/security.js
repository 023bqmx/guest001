import crypto from 'node:crypto';
import session from 'express-session';
import rateLimit from 'express-rate-limit';
import { config, isTest } from './config.js';
import { AppError } from './util.js';
import { SqliteStore } from './sessionStore.js';

export function makeSessions(db) {
  // Each session middleware needs its own store instance: express-session binds cookie options to the store.
  const base = {
    secret: config.sessionSecret, resave: false, saveUninitialized: false, rolling: true, unset: 'destroy',
  };
  // User and admin use different cookies; the admin cookie is only ever sent to /api/admin.
  const userSession = session({ ...base, store: new SqliteStore(db), name: 'bom.sid',
    cookie: { httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, path: '/api', maxAge: config.userSessionMinutes * 60000 } });
  const adminSession = session({ ...base, store: new SqliteStore(db), name: 'bom.admin',
    cookie: { httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, path: '/api/admin', maxAge: config.adminSessionMinutes * 60000 } });
  return { userSession, adminSession };
}

export function issueCsrf(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}

/** Synchronizer-token CSRF check for every state-changing request. */
export function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const sent = String(req.get('x-csrf-token') || '');
  const expected = req.session?.csrf || '';
  const ok = sent.length === expected.length && expected.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
  if (!ok) return next(new AppError(403, 'คำขอไม่ถูกต้อง กรุณารีเฟรชหน้าแล้วลองใหม่', 'CSRF'));
  next();
}

export function regenerate(req) {
  return new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
}
export function destroy(req) {
  return new Promise((resolve) => req.session.destroy(() => resolve()));
}

export function requireUser(db, { allowPinChange = false } = {}) {
  return async (req, _res, next) => {
    const id = req.session?.userId;
    if (!id) return next(new AppError(401, 'กรุณาเข้าสู่ระบบ', 'UNAUTHENTICATED'));
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user || user.status !== 'active') {
      await destroy(req);
      return next(new AppError(403, 'บัญชีถูกระงับการใช้งาน', 'SUSPENDED'));
    }
    if (user.must_change_pin && !allowPinChange) return next(new AppError(403, 'กรุณาเปลี่ยน PIN ก่อนใช้งาน', 'MUST_CHANGE_PIN'));
    req.user = user;
    next();
  };
}

export function requireAdmin(db) {
  return (req, _res, next) => {
    const id = req.session?.adminId;
    if (!id) return next(new AppError(401, 'กรุณาเข้าสู่ระบบผู้ดูแล', 'UNAUTHENTICATED'));
    const admin = db.prepare('SELECT id, username, role FROM admins WHERE id = ?').get(id);
    if (!admin) return next(new AppError(401, 'กรุณาเข้าสู่ระบบผู้ดูแล', 'UNAUTHENTICATED'));
    req.admin = admin;
    next();
  };
}

const limiter = (windowMin, max, message) => rateLimit({
  windowMs: windowMin * 60000, limit: isTest ? 10000 : max, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: message, code: 'RATE_LIMIT' }),
});
export const loginLimiter = limiter(15, 30, 'พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่');
export const adminLoginLimiter = limiter(15, 10, 'พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่');
export const requestLimiter = limiter(60, 5, 'ส่งคำขอบ่อยเกินไป กรุณารอสักครู่');
export const lookupLimiter = limiter(5, 40, 'ตรวจสอบเลขบัญชีบ่อยเกินไป กรุณารอสักครู่');
export const apiLimiter = limiter(1, 300, 'ใช้งานบ่อยเกินไป กรุณารอสักครู่');

/** Per-credential lockout after repeated failures (on top of per-IP rate limits). */
export function lockState(row, now = Date.now()) {
  return row?.locked_until && row.locked_until > now ? Math.ceil((row.locked_until - now) / 60000) : 0;
}
