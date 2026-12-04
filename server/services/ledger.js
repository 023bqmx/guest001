import { AppError, newRef, normalizeAccountNumber, formatAccountNumber } from '../util.js';
import { config } from '../config.js';
import { publishUser } from './notify.js';

const userById = (db, id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

function insertTxn(db, t) {
  const info = db.prepare(`INSERT INTO transactions (ref, type, sender_id, receiver_id, amount, description, note, admin_id, idempotency_key)
    VALUES (@ref, @type, @sender_id, @receiver_id, @amount, @description, @note, @admin_id, @idempotency_key)`).run({
    ref: newRef(), sender_id: null, receiver_id: null, description: null, note: null, admin_id: null, idempotency_key: null, ...t,
  });
  return info.lastInsertRowid;
}

function insertEntry(db, txnId, userId, kind, wallet, amount, title) {
  const u = userById(db, userId);
  db.prepare(`INSERT INTO ledger_entries (transaction_id, user_id, kind, wallet, amount, title, account_after, cash_after)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(txnId, userId, kind, wallet, amount, title, u.account_balance, u.cash_balance);
}

function changeBalance(db, userId, column, delta) {
  if (!['account_balance', 'cash_balance'].includes(column)) throw new Error('bad column');
  const r = db.prepare(`UPDATE users SET ${column} = ${column} + ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id = ? AND ${column} + ? >= 0`).run(delta, userId, delta);
  if (r.changes !== 1) throw new AppError(400, 'ยอดเงินไม่เพียงพอ', 'INSUFFICIENT_FUNDS');
}

/** Returns the earlier result if this idempotency key was already used (prevents double submit). */
function replay(db, key) {
  if (!key) return null;
  return db.prepare('SELECT * FROM transactions WHERE idempotency_key = ?').get(key) || null;
}

function checkAmount(satang) {
  if (!Number.isSafeInteger(satang) || satang <= 0) throw new AppError(400, 'จำนวนเงินไม่ถูกต้อง', 'INVALID_AMOUNT');
  if (satang > config.maxTxnSatang) throw new AppError(400, 'จำนวนเงินเกินวงเงินต่อรายการ', 'LIMIT_EXCEEDED');
}

function assertActive(u, who = 'บัญชี') {
  if (!u) throw new AppError(404, `ไม่พบ${who}`, 'NOT_FOUND');
  if (u.status !== 'active') throw new AppError(403, `${who}ถูกระงับการใช้งาน`, 'SUSPENDED');
}

const summary = (db, txnId) => db.prepare('SELECT * FROM transactions WHERE id = ?').get(txnId);

export function deposit(db, userId, satang, idemKey) {
  checkAmount(satang);
  const key = idemKey ? `dep:${userId}:${idemKey}` : null;
  const txn = db.transaction(() => {
    const prev = replay(db, key);
    if (prev) return prev;
    const u = userById(db, userId);
    assertActive(u);
    if (u.cash_balance < satang) throw new AppError(400, 'เงินสดในมือไม่เพียงพอ', 'INSUFFICIENT_CASH');
    changeBalance(db, userId, 'cash_balance', -satang);
    changeBalance(db, userId, 'account_balance', satang);
    const id = insertTxn(db, { type: 'deposit', receiver_id: userId, amount: satang, description: 'ฝากเงินเข้าบัญชี', idempotency_key: key });
    insertEntry(db, id, userId, 'deposit', 'account', satang, 'ฝากเงินเข้าบัญชี');
    return summary(db, id);
  }).immediate();
  publishUser(userId, 'balance', {});
  return txn;
}

export function findRecipient(db, accountInput) {
  const acc = normalizeAccountNumber(accountInput);
  return db.prepare('SELECT id, account_number, full_name, status FROM users WHERE account_number = ?').get(acc) || null;
}

export function transfer(db, senderId, toAccount, satang, note, idemKey) {
  checkAmount(satang);
  const key = idemKey ? `trf:${senderId}:${idemKey}` : null;
  let receiverId;
  const result = db.transaction(() => {
    const prev = replay(db, key);
    if (prev) return prev;
    const sender = userById(db, senderId);
    assertActive(sender, 'บัญชีของคุณ');
    const rcv = findRecipient(db, toAccount);
    if (!rcv) throw new AppError(404, 'ไม่พบเลขบัญชีผู้รับ', 'RECIPIENT_NOT_FOUND');
    if (rcv.id === senderId) throw new AppError(400, 'ไม่สามารถโอนเข้าบัญชีตัวเองได้', 'SELF_TRANSFER');
    if (rcv.status !== 'active') throw new AppError(400, 'บัญชีผู้รับไม่สามารถรับโอนได้', 'RECIPIENT_INACTIVE');
    if (sender.account_balance < satang) throw new AppError(400, 'ยอดเงินในบัญชีไม่เพียงพอ', 'INSUFFICIENT_FUNDS');
    receiverId = rcv.id;
    changeBalance(db, senderId, 'account_balance', -satang);
    changeBalance(db, rcv.id, 'account_balance', satang);
    const id = insertTxn(db, {
      type: 'transfer', sender_id: senderId, receiver_id: rcv.id, amount: satang,
      description: `โอนเงินจาก ${formatAccountNumber(sender.account_number)} ไป ${formatAccountNumber(rcv.account_number)}`,
      note: note || null, idempotency_key: key,
    });
    insertEntry(db, id, senderId, 'transfer_out', 'account', -satang, `โอนให้ ${rcv.full_name}`);
    insertEntry(db, id, rcv.id, 'transfer_in', 'account', satang, `รับโอนจาก ${sender.full_name}`);
    return summary(db, id);
  }).immediate();
  publishUser(senderId, 'balance', {});
  if (receiverId) publishUser(receiverId, 'balance', { received: result.amount });
  return result;
}

/** Admin balance adjustment: always a new transaction, never an edit of history. */
export function adjust(db, { adminId, userId, wallet, direction, satang, reason, idemKey, ip }) {
  checkAmount(satang);
  if (!['account', 'cash'].includes(wallet)) throw new AppError(400, 'ประเภทยอดเงินไม่ถูกต้อง');
  if (!['credit', 'debit'].includes(direction)) throw new AppError(400, 'ประเภทการปรับยอดไม่ถูกต้อง');
  const key = idemKey ? `adj:${adminId}:${idemKey}` : null;
  const result = db.transaction(() => {
    const prev = replay(db, key);
    if (prev) return { txn: prev, replayed: true };
    const before = userById(db, userId);
    if (!before) throw new AppError(404, 'ไม่พบบัญชี', 'NOT_FOUND');
    const delta = direction === 'credit' ? satang : -satang;
    const column = wallet === 'account' ? 'account_balance' : 'cash_balance';
    if (before[column] + delta < 0) throw new AppError(400, 'หักยอดเกินกว่ายอดคงเหลือไม่ได้', 'INSUFFICIENT_FUNDS');
    changeBalance(db, userId, column, delta);
    const walletName = wallet === 'account' ? 'เงินในบัญชี' : 'เงินสดในมือ';
    const id = insertTxn(db, {
      type: 'adjustment', sender_id: direction === 'debit' ? userId : null, receiver_id: direction === 'credit' ? userId : null,
      amount: satang, description: `ปรับยอด${walletName} (${direction === 'credit' ? 'เพิ่ม' : 'หัก'})`, note: reason, admin_id: adminId, idempotency_key: key,
    });
    insertEntry(db, id, userId, direction === 'credit' ? 'adjust_in' : 'adjust_out', wallet, delta, 'ปรับยอดโดยเจ้าหน้าที่');
    const after = userById(db, userId);
    db.prepare('INSERT INTO audit_logs (admin_id, action, target_user_id, description, ip) VALUES (?, ?, ?, ?, ?)').run(
      adminId, 'BALANCE_ADJUST', userId,
      `${direction === 'credit' ? 'เพิ่ม' : 'หัก'}${walletName} ${satang / 100} บาท (ก่อน ${before[column] / 100} → หลัง ${after[column] / 100}) เหตุผล: ${reason}`, ip || null);
    return { txn: summary(db, id), before: before[column], after: after[column] };
  }).immediate();
  publishUser(userId, 'balance', {});
  return result;
}

/** Record opening balances as history entries so every baht is traceable. Must run inside a DB transaction. */
export function recordOpening(db, { userId, adminId, accountSatang, cashSatang }) {
  for (const [wallet, amt] of [['account', accountSatang], ['cash', cashSatang]]) {
    if (amt > 0) {
      const id = insertTxn(db, { type: 'opening', receiver_id: userId, amount: amt, admin_id: adminId,
        description: wallet === 'account' ? 'ยอดเงินเริ่มต้นในบัญชี' : 'เงินสดเริ่มต้น' });
      insertEntry(db, id, userId, 'opening', wallet, amt, wallet === 'account' ? 'ยอดเปิดบัญชี' : 'เงินสดเริ่มต้น');
    }
  }
}
