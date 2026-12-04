import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError, toSatang, normalizeAccountNumber, isValidAccountNumber, formatAccountNumber } from '../util.js';
import { csrfGuard, issueCsrf, regenerate, destroy, requireUser, loginLimiter, requestLimiter, lookupLimiter, lockState } from '../security.js';
import { deposit, transfer, findRecipient } from '../services/ledger.js';
import { createNotification, subscribeUser } from '../services/notify.js';

const DUMMY_HASH = bcrypt.hashSync('000000-dummy', 4);
const pinSchema = z.string().regex(/^\d{6}$/, 'PIN ต้องเป็นตัวเลข 6 หลัก');
const idemSchema = z.string().regex(/^[A-Za-z0-9-]{8,64}$/).optional();

export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) throw new AppError(400, r.error.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง', 'VALIDATION');
  return r.data;
}

export function isWeakPin(pin) {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const seq = '01234567890', rev = '09876543210';
  return seq.includes(pin) || rev.includes(pin);
}

export function publicUser(u) {
  return {
    id: u.id, accountNumber: formatAccountNumber(u.account_number), fullName: u.full_name, status: u.status,
    accountBalance: u.account_balance / 100, cashBalance: u.cash_balance / 100, mustChangePin: !!u.must_change_pin,
  };
}

export function entryView(e) {
  return {
    id: e.id, kind: e.kind, wallet: e.wallet, title: e.title, amount: e.amount / 100,
    accountAfter: e.account_after / 100, cashAfter: e.cash_after / 100, createdAt: e.created_at,
    ref: e.ref, note: e.note, txnType: e.type,
    counterpart: e.counterpart_acc ? { name: e.counterpart_name, accountNumber: formatAccountNumber(e.counterpart_acc) } : null,
  };
}

const KIND_FILTER = {
  deposit: ['deposit'], in: ['transfer_in'], out: ['transfer_out'], adjust: ['adjust_in', 'adjust_out', 'opening'],
};

/** Convert a YYYY-MM-DD date in Bangkok time to a UTC ISO string boundary. */
export function bkkDate(d, endOfDay) {
  if (!d) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new AppError(400, 'รูปแบบวันที่ไม่ถูกต้อง');
  const t = new Date(`${d}T00:00:00+07:00`).getTime() + (endOfDay ? 86400000 : 0);
  if (Number.isNaN(t)) throw new AppError(400, 'รูปแบบวันที่ไม่ถูกต้อง');
  return new Date(t).toISOString();
}

const ENTRY_SELECT = `SELECT le.*, t.ref, t.note, t.type,
  CASE WHEN le.kind = 'transfer_out' THEN r.full_name WHEN le.kind = 'transfer_in' THEN s.full_name END AS counterpart_name,
  CASE WHEN le.kind = 'transfer_out' THEN r.account_number WHEN le.kind = 'transfer_in' THEN s.account_number END AS counterpart_acc
  FROM ledger_entries le JOIN transactions t ON t.id = le.transaction_id
  LEFT JOIN users s ON s.id = t.sender_id LEFT JOIN users r ON r.id = t.receiver_id`;

export function userRouter(db) {
  const r = express.Router();
  r.use(csrfGuard);

  r.get('/csrf', (req, res) => res.json({ csrfToken: issueCsrf(req) }));

  r.post('/auth/login', loginLimiter, async (req, res) => {
    const body = parse(z.object({ accountNumber: z.string().max(20), pin: z.string().max(12) }), req.body);
    const acc = normalizeAccountNumber(body.accountNumber);
    const user = /^\d{10}$/.test(acc) ? db.prepare('SELECT * FROM users WHERE account_number = ?').get(acc) : null;
    const generic = new AppError(401, 'เลขบัญชีหรือ PIN ไม่ถูกต้อง', 'BAD_CREDENTIALS');
    if (!user) { await bcrypt.compare(body.pin, DUMMY_HASH); throw generic; }
    const lockedMin = lockState(user);
    if (lockedMin) throw new AppError(423, `บัญชีถูกล็อกชั่วคราวเนื่องจากกรอก PIN ผิดหลายครั้ง กรุณาลองใหม่ใน ${lockedMin} นาที`, 'LOCKED');
    const ok = await bcrypt.compare(body.pin, user.pin_hash);
    if (!ok) {
      const attempts = user.failed_pin_attempts + 1;
      if (attempts >= config.maxPinAttempts) {
        db.prepare('UPDATE users SET failed_pin_attempts = 0, locked_until = ? WHERE id = ?').run(Date.now() + config.lockMinutes * 60000, user.id);
        throw new AppError(423, `กรอก PIN ผิดเกิน ${config.maxPinAttempts} ครั้ง บัญชีถูกล็อก ${config.lockMinutes} นาที`, 'LOCKED');
      }
      db.prepare('UPDATE users SET failed_pin_attempts = ? WHERE id = ?').run(attempts, user.id);
      throw generic;
    }
    if (user.status !== 'active') throw new AppError(403, 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อเจ้าหน้าที่', 'SUSPENDED');
    db.prepare('UPDATE users SET failed_pin_attempts = 0, locked_until = NULL WHERE id = ?').run(user.id);
    await regenerate(req);
    req.session.userId = user.id;
    const csrfToken = issueCsrf(req);
    res.json({ user: publicUser(user), csrfToken });
  });

  r.post('/auth/logout', async (req, res) => {
    await destroy(req);
    res.clearCookie('bom.sid', { path: '/api' });
    res.json({ ok: true });
  });

  r.post('/account-requests', requestLimiter, (req, res) => {
    const body = parse(z.object({
      fullName: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุล').max(100),
      phone: z.string().trim().regex(/^0\d{8,9}$/, 'เบอร์ติดต่อไม่ถูกต้อง (เช่น 0812345678)'),
      email: z.union([z.literal(''), z.email('อีเมลไม่ถูกต้อง').max(120)]).optional(),
      details: z.string().trim().max(500).optional(),
    }), req.body);
    const id = db.transaction(() => {
      const info = db.prepare('INSERT INTO account_requests (full_name, phone, email, details) VALUES (?, ?, ?, ?)')
        .run(body.fullName, body.phone, body.email || null, body.details || null);
      createNotification(db, { type: 'account_request', message: `คำขอเปิดบัญชีใหม่จาก ${body.fullName}`, refType: 'account_request', refId: info.lastInsertRowid });
      return info.lastInsertRowid;
    })();
    res.status(201).json({ ok: true, requestId: id });
  });

  // ---- authenticated (PIN change allowed even when forced) ----
  r.get('/me', requireUser(db, { allowPinChange: true }), (req, res) => res.json({ user: publicUser(req.user) }));

  r.post('/auth/change-pin', requireUser(db, { allowPinChange: true }), async (req, res) => {
    const body = parse(z.object({ currentPin: z.string().max(12), newPin: pinSchema }), req.body);
    if (!(await bcrypt.compare(body.currentPin, req.user.pin_hash))) throw new AppError(400, 'PIN ปัจจุบันไม่ถูกต้อง', 'BAD_PIN');
    if (body.currentPin === body.newPin) throw new AppError(400, 'PIN ใหม่ต้องไม่ซ้ำกับ PIN เดิม');
    if (isWeakPin(body.newPin)) throw new AppError(400, 'PIN ง่ายเกินไป หลีกเลี่ยงเลขเรียงหรือเลขซ้ำ');
    const hash = await bcrypt.hash(body.newPin, config.bcryptRounds);
    db.prepare("UPDATE users SET pin_hash = ?, must_change_pin = 0, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(hash, req.user.id);
    res.json({ ok: true });
  });

  const auth = requireUser(db);

  r.get('/me/stream', auth, (req, res) => subscribeUser(req.user.id, req, res));

  r.get('/me/transactions', auth, (req, res) => {
    const q = parse(z.object({
      type: z.enum(['all', 'deposit', 'in', 'out', 'adjust']).default('all'),
      from: z.string().optional(), to: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(30),
      before: z.coerce.number().int().positive().optional(),
    }), req.query);
    const where = ['le.user_id = ?'];
    const args = [req.user.id];
    if (q.type !== 'all') { const k = KIND_FILTER[q.type]; where.push(`le.kind IN (${k.map(() => '?').join(',')})`); args.push(...k); }
    if (q.from) { where.push('le.created_at >= ?'); args.push(bkkDate(q.from)); }
    if (q.to) { where.push('le.created_at < ?'); args.push(bkkDate(q.to, true)); }
    if (q.before) { where.push('le.id < ?'); args.push(q.before); }
    const rows = db.prepare(`${ENTRY_SELECT} WHERE ${where.join(' AND ')} ORDER BY le.id DESC LIMIT ?`).all(...args, q.limit + 1);
    const hasMore = rows.length > q.limit;
    res.json({ items: rows.slice(0, q.limit).map(entryView), hasMore });
  });

  r.get('/me/transactions/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    const row = Number.isInteger(id) ? db.prepare(`${ENTRY_SELECT} WHERE le.id = ? AND le.user_id = ?`).get(id, req.user.id) : null;
    if (!row) throw new AppError(404, 'ไม่พบรายการ', 'NOT_FOUND');
    res.json({ item: entryView(row) });
  });

  r.post('/deposit', auth, (req, res) => {
    const body = parse(z.object({ amount: z.union([z.string(), z.number()]), idempotencyKey: idemSchema }), req.body);
    const txn = deposit(db, req.user.id, toSatang(body.amount), body.idempotencyKey);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ ok: true, ref: txn.ref, amount: txn.amount / 100, createdAt: txn.created_at, user: publicUser(u) });
  });

  r.post('/transfer/lookup', auth, lookupLimiter, (req, res) => {
    const body = parse(z.object({ accountNumber: z.string().max(20) }), req.body);
    const acc = normalizeAccountNumber(body.accountNumber);
    if (!isValidAccountNumber(acc)) throw new AppError(400, 'เลขบัญชีไม่ถูกต้อง', 'INVALID_ACCOUNT');
    const rcv = findRecipient(db, acc);
    if (!rcv) throw new AppError(404, 'ไม่พบเลขบัญชีนี้ในระบบ', 'RECIPIENT_NOT_FOUND');
    if (rcv.id === req.user.id) throw new AppError(400, 'ไม่สามารถโอนเข้าบัญชีตัวเองได้', 'SELF_TRANSFER');
    if (rcv.status !== 'active') throw new AppError(400, 'บัญชีผู้รับไม่สามารถรับโอนได้', 'RECIPIENT_INACTIVE');
    res.json({ accountNumber: formatAccountNumber(rcv.account_number), fullName: rcv.full_name });
  });

  r.post('/transfer', auth, async (req, res) => {
    const body = parse(z.object({
      toAccount: z.string().max(20), amount: z.union([z.string(), z.number()]),
      note: z.string().trim().max(100).optional(), pin: z.string().max(12), idempotencyKey: idemSchema,
    }), req.body);
    // Confirm PIN; failures count toward the same lockout as login.
    if (!(await bcrypt.compare(body.pin, req.user.pin_hash))) {
      const attempts = req.user.failed_pin_attempts + 1;
      if (attempts >= config.maxPinAttempts) {
        db.prepare('UPDATE users SET failed_pin_attempts = 0, locked_until = ? WHERE id = ?').run(Date.now() + config.lockMinutes * 60000, req.user.id);
        await destroy(req);
        throw new AppError(423, `กรอก PIN ผิดเกิน ${config.maxPinAttempts} ครั้ง ระบบออกจากระบบและล็อกบัญชี ${config.lockMinutes} นาที`, 'LOCKED');
      }
      db.prepare('UPDATE users SET failed_pin_attempts = ? WHERE id = ?').run(attempts, req.user.id);
      throw new AppError(400, `PIN ไม่ถูกต้อง (เหลืออีก ${config.maxPinAttempts - attempts} ครั้ง)`, 'BAD_PIN');
    }
    db.prepare('UPDATE users SET failed_pin_attempts = 0 WHERE id = ?').run(req.user.id);
    const txn = transfer(db, req.user.id, body.toAccount, toSatang(body.amount), body.note, body.idempotencyKey);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const rcv = db.prepare('SELECT full_name, account_number FROM users WHERE id = ?').get(txn.receiver_id);
    res.json({ ok: true, ref: txn.ref, amount: txn.amount / 100, note: txn.note, createdAt: txn.created_at,
      recipient: { fullName: rcv.full_name, accountNumber: formatAccountNumber(rcv.account_number) }, user: publicUser(u) });
  });

  return r;
}
