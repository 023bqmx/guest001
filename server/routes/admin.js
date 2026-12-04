import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError, toSatang, normalizeAccountNumber, randomAccountNumber, formatAccountNumber } from '../util.js';
import { csrfGuard, issueCsrf, regenerate, destroy, requireAdmin, adminLoginLimiter, lockState } from '../security.js';
import { adjust, recordOpening } from '../services/ledger.js';
import { subscribeAdmin } from '../services/notify.js';
import { parse, isWeakPin, bkkDate } from './user.js';

const DUMMY_HASH = bcrypt.hashSync('dummy-admin-password', 4);
const idemSchema = z.string().regex(/^[A-Za-z0-9-]{8,64}$/).optional();
const moneyInput = z.union([z.string(), z.number()]);

function audit(db, req, action, targetUserId, description) {
  db.prepare('INSERT INTO audit_logs (admin_id, action, target_user_id, description, ip) VALUES (?, ?, ?, ?, ?)')
    .run(req.admin?.id ?? null, action, targetUserId ?? null, description ?? null, req.ip);
}

const accountView = (u) => ({
  id: u.id, accountNumber: formatAccountNumber(u.account_number), fullName: u.full_name, phone: u.phone, email: u.email,
  status: u.status, accountBalance: u.account_balance / 100, cashBalance: u.cash_balance / 100,
  mustChangePin: !!u.must_change_pin, locked: lockState(u) > 0, createdAt: u.created_at, requestId: u.request_id,
});

const txnView = (t) => ({
  id: t.id, ref: t.ref, type: t.type, amount: t.amount / 100, description: t.description, note: t.note, createdAt: t.created_at,
  sender: t.s_acc ? { id: t.sender_id, name: t.s_name, accountNumber: formatAccountNumber(t.s_acc) } : null,
  receiver: t.r_acc ? { id: t.receiver_id, name: t.r_name, accountNumber: formatAccountNumber(t.r_acc) } : null,
  admin: t.admin_name || null,
});
const TXN_SELECT = `SELECT t.*, s.full_name s_name, s.account_number s_acc, r.full_name r_name, r.account_number r_acc, a.username admin_name
  FROM transactions t LEFT JOIN users s ON s.id = t.sender_id LEFT JOIN users r ON r.id = t.receiver_id LEFT JOIN admins a ON a.id = t.admin_id`;

const requestView = (q) => ({
  id: q.id, fullName: q.full_name, phone: q.phone, email: q.email, details: q.details, status: q.status,
  createdAt: q.created_at, reviewedAt: q.reviewed_at, reviewedBy: q.reviewer || null,
  account: q.acc ? { id: q.user_id, accountNumber: formatAccountNumber(q.acc) } : null,
});
const REQ_SELECT = `SELECT q.*, a.username reviewer, u.id user_id, u.account_number acc FROM account_requests q
  LEFT JOIN admins a ON a.id = q.reviewed_by LEFT JOIN users u ON u.request_id = q.id`;

const like = (s) => `%${s.replace(/[%_\\]/g, (c) => '\\' + c)}%`;

export function adminRouter(db) {
  const r = express.Router();
  r.use(csrfGuard);
  r.get('/csrf', (req, res) => res.json({ csrfToken: issueCsrf(req) }));

  r.post('/auth/login', adminLoginLimiter, async (req, res) => {
    const body = parse(z.object({ username: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ใช้').max(50), password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(200) }), req.body);
    const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(body.username);
    const generic = new AppError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 'BAD_CREDENTIALS');
    if (!admin) { await bcrypt.compare(body.password, DUMMY_HASH); throw generic; }
    const lockedMin = lockState(admin);
    if (lockedMin) throw new AppError(423, `บัญชีผู้ดูแลถูกล็อกชั่วคราว กรุณาลองใหม่ใน ${lockedMin} นาที`, 'LOCKED');
    if (!(await bcrypt.compare(body.password, admin.password_hash))) {
      const n = admin.failed_attempts + 1;
      const lock = n >= config.maxPinAttempts;
      db.prepare('UPDATE admins SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(lock ? 0 : n, lock ? Date.now() + config.lockMinutes * 60000 : null, admin.id);
      db.prepare('INSERT INTO audit_logs (admin_id, action, description, ip) VALUES (?, ?, ?, ?)').run(admin.id, 'ADMIN_LOGIN_FAILED', lock ? 'ล็อกบัญชีผู้ดูแล' : null, req.ip);
      throw lock ? new AppError(423, `รหัสผ่านผิดเกิน ${config.maxPinAttempts} ครั้ง ล็อก ${config.lockMinutes} นาที`, 'LOCKED') : generic;
    }
    db.prepare('UPDATE admins SET failed_attempts = 0, locked_until = NULL WHERE id = ?').run(admin.id);
    await regenerate(req);
    req.session.adminId = admin.id;
    req.admin = admin;
    audit(db, req, 'ADMIN_LOGIN', null, null);
    res.json({ admin: { id: admin.id, username: admin.username, role: admin.role }, csrfToken: issueCsrf(req) });
  });

  r.post('/auth/logout', async (req, res) => {
    if (req.session?.adminId) db.prepare('INSERT INTO audit_logs (admin_id, action, ip) VALUES (?, ?, ?)').run(req.session.adminId, 'ADMIN_LOGOUT', req.ip);
    await destroy(req);
    res.clearCookie('bom.admin', { path: '/api/admin' });
    res.json({ ok: true });
  });

  // ---- everything below requires an authenticated admin (checked server-side on every request) ----
  r.use(requireAdmin(db));

  r.get('/me', (req, res) => res.json({ admin: req.admin }));

  r.get('/overview', (_req, res) => {
    const c = db.prepare(`SELECT COUNT(*) total, SUM(status = 'active') active, COALESCE(SUM(account_balance),0) acc, COALESCE(SUM(cash_balance),0) cash FROM users`).get();
    const pending = db.prepare("SELECT COUNT(*) n FROM account_requests WHERE status = 'pending'").get().n;
    const unread = db.prepare('SELECT COUNT(*) n FROM notifications WHERE is_read = 0').get().n;
    const recent = db.prepare(`${TXN_SELECT} ORDER BY t.id DESC LIMIT 8`).all().map(txnView);
    const notifications = db.prepare('SELECT * FROM notifications WHERE is_read = 0 ORDER BY id DESC LIMIT 5').all();
    res.json({ totalAccounts: c.total, activeAccounts: c.active || 0, pendingRequests: pending, unreadNotifications: unread,
      totalAccountBalance: c.acc / 100, totalCash: c.cash / 100, recentTransactions: recent, notifications });
  });

  // ---- accounts ----
  r.get('/accounts', (req, res) => {
    const q = parse(z.object({ q: z.string().trim().max(100).optional(), status: z.enum(['all', 'active', 'suspended']).default('all') }), req.query);
    const where = []; const args = [];
    if (q.q) {
      const digits = normalizeAccountNumber(q.q);
      if (/^\d+$/.test(digits)) { where.push("account_number LIKE ? ESCAPE '\\'"); args.push(like(digits)); }
      else { where.push("full_name LIKE ? ESCAPE '\\'"); args.push(like(q.q)); }
    }
    if (q.status !== 'all') { where.push('status = ?'); args.push(q.status); }
    const rows = db.prepare(`SELECT * FROM users ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`).all(...args);
    res.json({ items: rows.map(accountView) });
  });

  const getUser = (id) => {
    const u = Number.isInteger(Number(id)) ? db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id)) : null;
    if (!u) throw new AppError(404, 'ไม่พบบัญชี', 'NOT_FOUND');
    return u;
  };

  r.get('/accounts/:id', (req, res) => {
    const u = getUser(req.params.id);
    const txns = db.prepare(`${TXN_SELECT} WHERE t.sender_id = ? OR t.receiver_id = ? ORDER BY t.id DESC LIMIT 50`).all(u.id, u.id).map(txnView);
    const logs = db.prepare('SELECT l.*, a.username FROM audit_logs l LEFT JOIN admins a ON a.id = l.admin_id WHERE target_user_id = ? ORDER BY l.id DESC LIMIT 30').all(u.id);
    res.json({ account: accountView(u), transactions: txns, auditLogs: logs });
  });

  r.post('/accounts', async (req, res) => {
    const body = parse(z.object({
      fullName: z.string().trim().min(2, 'กรุณากรอกชื่อเจ้าของบัญชี').max(100),
      phone: z.string().trim().max(20).optional(), email: z.string().trim().max(120).optional(),
      pin: z.string().regex(/^\d{6}$/, 'PIN เริ่มต้นต้องเป็นตัวเลข 6 หลัก'),
      initialCash: moneyInput.optional(), initialBalance: moneyInput.optional(),
      requestId: z.number().int().positive().optional(),
    }), req.body);
    const opt = (v) => (v === undefined || v === '' || Number(String(v).replace(/,/g, '')) === 0 ? 0 : toSatang(v));
    const cash = opt(body.initialCash);
    const bal = opt(body.initialBalance);
    if (cash > config.maxTxnSatang * 10 || bal > config.maxTxnSatang * 10) throw new AppError(400, 'ยอดเริ่มต้นสูงเกินไป');
    const pinHash = await bcrypt.hash(body.pin, config.bcryptRounds);
    const created = db.transaction(() => {
      if (body.requestId) {
        const rq = db.prepare('SELECT q.*, u.id uid FROM account_requests q LEFT JOIN users u ON u.request_id = q.id WHERE q.id = ?').get(body.requestId);
        if (!rq) throw new AppError(404, 'ไม่พบคำขอเปิดบัญชี');
        if (rq.status === 'rejected') throw new AppError(400, 'คำขอนี้ถูกปฏิเสธแล้ว');
        if (rq.uid) throw new AppError(409, 'คำขอนี้ถูกสร้างบัญชีไปแล้ว');
      }
      let acc;
      for (let i = 0; i < 20 && !acc; i++) {
        const c = randomAccountNumber();
        if (!db.prepare('SELECT 1 FROM users WHERE account_number = ?').get(c)) acc = c;
      }
      if (!acc) throw new AppError(500, 'สร้างเลขบัญชีไม่สำเร็จ กรุณาลองใหม่');
      const info = db.prepare(`INSERT INTO users (account_number, full_name, phone, email, pin_hash, cash_balance, account_balance, must_change_pin, request_id, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).run(acc, body.fullName, body.phone || null, body.email || null, pinHash, cash, bal, body.requestId ?? null, req.admin.id);
      const userId = Number(info.lastInsertRowid);
      recordOpening(db, { userId, adminId: req.admin.id, accountSatang: bal, cashSatang: cash });
      if (body.requestId) {
        db.prepare("UPDATE account_requests SET status = 'approved', reviewed_by = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(req.admin.id, body.requestId);
      }
      audit(db, req, 'ACCOUNT_CREATE', userId, `สร้างบัญชี ${formatAccountNumber(acc)} (${body.fullName}) เงินในบัญชี ${bal / 100} เงินสด ${cash / 100}${body.requestId ? ` จากคำขอ #${body.requestId}` : ''}`);
      return { userId, acc };
    }).immediate();
    const u = getUser(created.userId);
    res.status(201).json({ account: accountView(u), initialPin: body.pin });
  });

  r.post('/accounts/:id/status', (req, res) => {
    const body = parse(z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().min(3, 'กรุณาระบุเหตุผล').max(300) }), req.body);
    const u = getUser(req.params.id);
    if (u.status === body.status) throw new AppError(400, 'สถานะบัญชีเป็นค่านี้อยู่แล้ว');
    db.transaction(() => {
      db.prepare("UPDATE users SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(body.status, u.id);
      if (body.status === 'suspended') db.prepare("DELETE FROM sessions WHERE json_extract(sess, '$.userId') = ?").run(u.id);
      audit(db, req, body.status === 'suspended' ? 'ACCOUNT_SUSPEND' : 'ACCOUNT_ACTIVATE', u.id, body.reason);
    })();
    res.json({ account: accountView(getUser(u.id)) });
  });

  // Permanently delete an account and everything recorded about it. Transfers with other
  // accounts stay in the other account's history (their balances depend on them) with this side detached.
  r.post('/accounts/:id/delete', (req, res) => {
    const u = getUser(req.params.id);
    const body = parse(z.object({ confirmAccountNumber: z.string().trim() }), req.body);
    if (body.confirmAccountNumber.replace(/\D/g, '') !== u.account_number) {
      throw new AppError(400, 'เลขบัญชีที่ยืนยันไม่ตรงกับบัญชีนี้', 'CONFIRM_MISMATCH');
    }
    db.transaction(() => {
      db.prepare('INSERT INTO account_purge (user_id) VALUES (?)').run(u.id);
      db.prepare('DELETE FROM ledger_entries WHERE user_id = ?').run(u.id);
      const txns = db.prepare('SELECT id FROM transactions WHERE sender_id = ? OR receiver_id = ?').all(u.id, u.id);
      const othersUse = db.prepare('SELECT 1 FROM ledger_entries WHERE transaction_id = ? LIMIT 1');
      for (const t of txns) {
        if (othersUse.get(t.id)) {
          db.prepare('UPDATE transactions SET sender_id = CASE WHEN sender_id = ? THEN NULL ELSE sender_id END, receiver_id = CASE WHEN receiver_id = ? THEN NULL ELSE receiver_id END WHERE id = ?').run(u.id, u.id, t.id);
        } else {
          db.prepare('DELETE FROM transactions WHERE id = ?').run(t.id);
        }
      }
      db.prepare('DELETE FROM audit_logs WHERE target_user_id = ?').run(u.id);
      db.prepare("DELETE FROM sessions WHERE json_extract(sess, '$.userId') = ?").run(u.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
      db.prepare('DELETE FROM account_purge WHERE user_id = ?').run(u.id);
      audit(db, req, 'ACCOUNT_DELETE', null, `ลบบัญชี ${formatAccountNumber(u.account_number)} (${u.full_name}) พร้อมประวัติทั้งหมด`);
    })();
    res.json({ ok: true });
  });

  r.post('/accounts/:id/reset-pin', async (req, res) => {
    const u = getUser(req.params.id);
    let pin;
    do { pin = String(crypto.randomInt(0, 1e6)).padStart(6, '0'); } while (isWeakPin(pin));
    const hash = await bcrypt.hash(pin, config.bcryptRounds);
    db.transaction(() => {
      db.prepare('UPDATE users SET pin_hash = ?, must_change_pin = 1, failed_pin_attempts = 0, locked_until = NULL WHERE id = ?').run(hash, u.id);
      db.prepare("DELETE FROM sessions WHERE json_extract(sess, '$.userId') = ?").run(u.id);
      audit(db, req, 'PIN_RESET', u.id, 'รีเซ็ต PIN และปลดล็อกบัญชี');
    })();
    res.json({ temporaryPin: pin, account: accountView(getUser(u.id)) });
  });

  r.post('/accounts/:id/adjust', (req, res) => {
    const body = parse(z.object({
      wallet: z.enum(['account', 'cash']), direction: z.enum(['credit', 'debit']), amount: moneyInput,
      reason: z.string().trim().min(3, 'กรุณาระบุเหตุผล (อย่างน้อย 3 ตัวอักษร)').max(300), idempotencyKey: idemSchema,
    }), req.body);
    const u = getUser(req.params.id);
    const out = adjust(db, { adminId: req.admin.id, userId: u.id, wallet: body.wallet, direction: body.direction,
      satang: toSatang(body.amount), reason: body.reason, idemKey: body.idempotencyKey, ip: req.ip });
    res.json({ ref: out.txn.ref, before: out.before / 100, after: out.after / 100, replayed: !!out.replayed, account: accountView(getUser(u.id)) });
  });

  // ---- transactions ----
  r.get('/transactions', (req, res) => {
    const q = parse(z.object({
      q: z.string().trim().max(100).optional(), type: z.enum(['all', 'deposit', 'transfer', 'adjustment', 'opening']).default('all'),
      from: z.string().optional(), to: z.string().optional(), page: z.coerce.number().int().min(1).default(1),
    }), req.query);
    const where = []; const args = [];
    if (q.q) {
      const digits = normalizeAccountNumber(q.q);
      if (/^\d+$/.test(digits)) { where.push("(s.account_number LIKE ? ESCAPE '\\' OR r.account_number LIKE ? ESCAPE '\\')"); args.push(like(digits), like(digits)); }
      else { where.push("(s.full_name LIKE ? ESCAPE '\\' OR r.full_name LIKE ? ESCAPE '\\' OR t.ref = ?)"); args.push(like(q.q), like(q.q), q.q.toUpperCase()); }
    }
    if (q.type !== 'all') { where.push('t.type = ?'); args.push(q.type); }
    if (q.from) { where.push('t.created_at >= ?'); args.push(bkkDate(q.from)); }
    if (q.to) { where.push('t.created_at < ?'); args.push(bkkDate(q.to, true)); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const pageSize = 30;
    const total = db.prepare(`SELECT COUNT(*) n FROM transactions t LEFT JOIN users s ON s.id = t.sender_id LEFT JOIN users r ON r.id = t.receiver_id ${w}`).get(...args).n;
    const rows = db.prepare(`${TXN_SELECT} ${w} ORDER BY t.id DESC LIMIT ? OFFSET ?`).all(...args, pageSize, (q.page - 1) * pageSize);
    res.json({ items: rows.map(txnView), total, page: q.page, pageSize });
  });

  // ---- account opening requests ----
  r.get('/requests', (req, res) => {
    const q = parse(z.object({ status: z.enum(['all', 'pending', 'approved', 'rejected']).default('all') }), req.query);
    const rows = db.prepare(`${REQ_SELECT} ${q.status !== 'all' ? 'WHERE q.status = ?' : ''} ORDER BY q.id DESC LIMIT 200`).all(...(q.status !== 'all' ? [q.status] : []));
    res.json({ items: rows.map(requestView) });
  });
  r.get('/requests/:id', (req, res) => {
    const row = db.prepare(`${REQ_SELECT} WHERE q.id = ?`).get(Number(req.params.id));
    if (!row) throw new AppError(404, 'ไม่พบคำขอ');
    res.json({ item: requestView(row) });
  });
  for (const [action, status] of [['approve', 'approved'], ['reject', 'rejected']]) {
    r.post(`/requests/:id/${action}`, (req, res) => {
      const body = parse(z.object({ reason: z.string().trim().max(300).optional() }), req.body || {});
      const row = db.prepare(`${REQ_SELECT} WHERE q.id = ?`).get(Number(req.params.id));
      if (!row) throw new AppError(404, 'ไม่พบคำขอ');
      if (row.acc) throw new AppError(409, 'คำขอนี้ถูกสร้างบัญชีแล้ว');
      if (row.status !== 'pending') throw new AppError(400, 'คำขอนี้ได้รับการพิจารณาแล้ว');
      db.transaction(() => {
        db.prepare("UPDATE account_requests SET status = ?, reviewed_by = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(status, req.admin.id, row.id);
        audit(db, req, action === 'approve' ? 'REQUEST_APPROVE' : 'REQUEST_REJECT', null, `คำขอ #${row.id} (${row.full_name})${body.reason ? ' เหตุผล: ' + body.reason : ''}`);
      })();
      res.json({ item: requestView(db.prepare(`${REQ_SELECT} WHERE q.id = ?`).get(row.id)) });
    });
  }

  // ---- notifications ----
  r.get('/notifications', (_req, res) => {
    const items = db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 30').all();
    const unread = db.prepare('SELECT COUNT(*) n FROM notifications WHERE is_read = 0').get().n;
    res.json({ items, unread });
  });
  r.get('/notifications/stream', (req, res) => subscribeAdmin(req, res));
  r.post('/notifications/read-all', (_req, res) => { db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run(); res.json({ ok: true }); });
  r.post('/notifications/:id/read', (req, res) => { db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(Number(req.params.id)); res.json({ ok: true }); });

  r.get('/audit-logs', (_req, res) => {
    const rows = db.prepare(`SELECT l.*, a.username, u.account_number, u.full_name FROM audit_logs l LEFT JOIN admins a ON a.id = l.admin_id
      LEFT JOIN users u ON u.id = l.target_user_id ORDER BY l.id DESC LIMIT 200`).all();
    res.json({ items: rows.map((l) => ({ ...l, account_number: l.account_number ? formatAccountNumber(l.account_number) : null })) });
  });

  return r;
}
