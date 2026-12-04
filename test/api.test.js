import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, makeUser, makeAdmin, loginUser, loginAdmin } from './helpers.js';
import { isValidAccountNumber, randomAccountNumber, toSatang } from '../server/util.js';

process.env.NODE_ENV = 'test';
let S;
before(async () => { S = await startServer(); });
after(async () => { await S.close(); });
const bal = (id) => S.db.prepare('SELECT account_balance a, cash_balance c FROM users WHERE id = ?').get(id);

test('utilities: account numbers and money parsing', () => {
  for (let i = 0; i < 50; i++) assert.ok(isValidAccountNumber(randomAccountNumber()));
  assert.equal(toSatang('1,234.5'), 123450);
  assert.throws(() => toSatang('-5'));
  assert.throws(() => toSatang('0'));
  assert.throws(() => toSatang('1.234'));
});

test('login: wrong PIN, success, lockout, suspended', async () => {
  const u = makeUser(S.db, { pin: '482915' });
  const c = client(S.base); await c.init();
  let r = await c.post('/auth/login', { accountNumber: u.acc, pin: '111111' });
  assert.equal(r.status, 401);
  r = await c.post('/auth/login', { accountNumber: '000-0-00000-0', pin: '111111' });
  assert.equal(r.status, 401);
  r = await c.post('/auth/login', { accountNumber: `${u.acc.slice(0,3)}-${u.acc[3]}-${u.acc.slice(4,9)}-${u.acc[9]}`, pin: u.pin });
  assert.equal(r.status, 200);
  assert.equal((await c.get('/me')).data.user.fullName, 'ทดสอบ');

  const v = makeUser(S.db);
  const c2 = client(S.base); await c2.init();
  for (let i = 0; i < 4; i++) assert.equal((await c2.post('/auth/login', { accountNumber: v.acc, pin: '000001' })).status, 401);
  assert.equal((await c2.post('/auth/login', { accountNumber: v.acc, pin: '000001' })).status, 423);
  assert.equal((await c2.post('/auth/login', { accountNumber: v.acc, pin: v.pin })).status, 423, 'locked even with right PIN');

  const s = makeUser(S.db, { status: 'suspended' });
  const c3 = client(S.base); await c3.init();
  assert.equal((await c3.post('/auth/login', { accountNumber: s.acc, pin: s.pin })).status, 403);
});

test('CSRF token is required for state-changing requests', async () => {
  const u = makeUser(S.db);
  const c = client(S.base); await c.init();
  c.setCsrf('');
  assert.equal((await c.post('/auth/login', { accountNumber: u.acc, pin: u.pin })).status, 403);
});

test('forced PIN change blocks other actions until changed', async () => {
  const u = makeUser(S.db, { mustChange: 1, cash: 100 });
  const c = await loginUser(S.base, u);
  assert.equal((await c.post('/deposit', { amount: 10 })).data.code, 'MUST_CHANGE_PIN');
  assert.equal((await c.post('/auth/change-pin', { currentPin: u.pin, newPin: '123456' })).status, 400, 'weak PIN rejected');
  assert.equal((await c.post('/auth/change-pin', { currentPin: u.pin, newPin: '739154' })).status, 200);
  assert.equal((await c.post('/deposit', { amount: 10 })).status, 200);
});

test('deposit moves cash to account and blocks overdrafts', async () => {
  const u = makeUser(S.db, { cash: 2200, balance: 13500 });
  const c = await loginUser(S.base, u);
  const r = await c.post('/deposit', { amount: '500', idempotencyKey: 'dep-key-0001' });
  assert.equal(r.status, 200);
  assert.deepEqual(bal(u.id), { a: 1400000, c: 170000 });
  // duplicate submit with same key is not applied twice
  assert.equal((await c.post('/deposit', { amount: '500', idempotencyKey: 'dep-key-0001' })).status, 200);
  assert.deepEqual(bal(u.id), { a: 1400000, c: 170000 });
  assert.equal((await c.post('/deposit', { amount: '1700.01' })).status, 400);
  assert.equal((await c.post('/deposit', { amount: '-5' })).status, 400);
  assert.deepEqual(bal(u.id), { a: 1400000, c: 170000 });
});

test('transfer: validations, PIN, atomic update, both histories', async () => {
  const a = makeUser(S.db, { name: 'ผู้โอน', balance: 1000 });
  const b = makeUser(S.db, { name: 'ผู้รับ', balance: 0 });
  const susp = makeUser(S.db, { status: 'suspended' });
  const c = await loginUser(S.base, a);
  assert.equal((await c.post('/transfer/lookup', { accountNumber: b.acc })).data.fullName, 'ผู้รับ');
  assert.equal((await c.post('/transfer/lookup', { accountNumber: a.acc })).status, 400);
  assert.equal((await c.post('/transfer/lookup', { accountNumber: susp.acc })).status, 400);
  assert.equal((await c.post('/transfer', { toAccount: b.acc, amount: 100, pin: '999999' })).data.code, 'BAD_PIN');
  assert.equal((await c.post('/transfer', { toAccount: b.acc, amount: 1000.01, pin: a.pin })).status, 400);
  assert.equal((await c.post('/transfer', { toAccount: a.acc, amount: 1, pin: a.pin })).data.code, 'SELF_TRANSFER');
  assert.equal((await c.post('/transfer', { toAccount: susp.acc, amount: 1, pin: a.pin })).data.code, 'RECIPIENT_INACTIVE');
  const r = await c.post('/transfer', { toAccount: b.acc, amount: 400, note: 'ค่าข้าว', pin: a.pin, idempotencyKey: 'trf-key-0001' });
  assert.equal(r.status, 200);
  await c.post('/transfer', { toAccount: b.acc, amount: 400, pin: a.pin, idempotencyKey: 'trf-key-0001' });
  assert.equal(bal(a.id).a, 60000);
  assert.equal(bal(b.id).a, 40000);
  const ha = (await c.get('/me/transactions?type=out')).data.items;
  assert.equal(ha.length, 1); assert.equal(ha[0].amount, -400); assert.equal(ha[0].title, 'โอนให้ ผู้รับ');
  const cb = await loginUser(S.base, b);
  const hb = (await cb.get('/me/transactions?type=in')).data.items;
  assert.equal(hb[0].amount, 400); assert.equal(hb[0].title, 'รับโอนจาก ผู้โอน');
  // user B cannot read user A's entry
  assert.equal((await cb.get(`/me/transactions/${ha[0].id}`)).status, 404);
});

test('concurrent transfers never overdraw', async () => {
  const a = makeUser(S.db, { balance: 100 });
  const b = makeUser(S.db);
  const c = await loginUser(S.base, a);
  const results = await Promise.all(Array.from({ length: 5 }, () => c.post('/transfer', { toAccount: b.acc, amount: 60, pin: a.pin })));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(bal(a.id).a + bal(b.id).a, 10000);
});

test('history is immutable at the database level', () => {
  assert.throws(() => S.db.prepare('UPDATE transactions SET amount = 1').run(), /immutable/);
  assert.throws(() => S.db.prepare('DELETE FROM ledger_entries').run(), /immutable/);
  assert.throws(() => S.db.prepare("UPDATE users SET account_balance = -1 WHERE id = 1").run(), /CHECK/);
});

test('admin API is protected; users cannot call it', async () => {
  const u = makeUser(S.db);
  const uc = await loginUser(S.base, u);
  const asUser = client(S.base, '/api/admin');
  for (const [k, v] of uc.jar) asUser.jar.set(k, v);
  assert.equal((await asUser.get('/overview')).status, 401);
  assert.equal((await client(S.base, '/api/admin').get('/accounts')).status, 401);
  const bad = client(S.base, '/api/admin'); await bad.init();
  makeAdmin(S.db, 'guard', 'correct-horse-1');
  assert.equal((await bad.post('/auth/login', { username: 'guard', password: 'nope' })).status, 401);
});

test('account request → notification → admin creates account → first login forces PIN change', async () => {
  const pub = client(S.base); await pub.init();
  assert.equal((await pub.post('/account-requests', { fullName: 'ส' })).status, 400);
  const rq = await pub.post('/account-requests', { fullName: 'ส้ม จี๊ดจ๊าด' });
  assert.equal(rq.status, 201);
  const admin = makeAdmin(S.db, 'mgr', 'manager-pass-123');
  const ac = await loginAdmin(S.base, admin);
  const notes = (await ac.get('/notifications')).data;
  assert.ok(notes.unread >= 1);
  assert.match(notes.items[0].message, /ส้ม จี๊ดจ๊าด/);
  const created = await ac.post('/accounts', { fullName: 'ส้ม จี๊ดจ๊าด', pin: '205813', initialCash: '2200', initialBalance: '13500', requestId: rq.data.requestId });
  assert.equal(created.status, 201);
  assert.match(created.data.account.accountNumber, /^\d{3}-\d-\d{5}-\d$/);
  assert.equal((await ac.post('/accounts', { fullName: 'ซ้ำ', pin: '205813', requestId: rq.data.requestId })).status, 409);
  const req = (await ac.get(`/requests/${rq.data.requestId}`)).data.item;
  assert.equal(req.status, 'approved');
  const uc = client(S.base); await uc.init();
  const login = await uc.post('/auth/login', { accountNumber: created.data.account.accountNumber, pin: '205813' });
  assert.equal(login.data.user.mustChangePin, true);
  assert.equal(login.data.user.accountBalance, 13500);
  const hist = (await (async () => { await uc.post('/auth/change-pin', { currentPin: '205813', newPin: '730146' }); return uc.get('/me/transactions'); })()).data.items;
  assert.equal(hist.length, 2, 'opening balances are recorded');
});

test('admin adjustment creates new records, logs admin, refuses negative result', async () => {
  const admin = makeAdmin(S.db, 'adj', 'adjuster-pass-1');
  const ac = await loginAdmin(S.base, admin);
  const u = makeUser(S.db, { balance: 100 });
  assert.equal((await ac.post(`/accounts/${u.id}/adjust`, { wallet: 'account', direction: 'credit', amount: 300, reason: '' })).status, 400);
  const r = await ac.post(`/accounts/${u.id}/adjust`, { wallet: 'account', direction: 'credit', amount: 300, reason: 'ชดเชยระบบขัดข้อง' });
  assert.equal(r.status, 200); assert.equal(r.data.before, 100); assert.equal(r.data.after, 400);
  assert.equal((await ac.post(`/accounts/${u.id}/adjust`, { wallet: 'account', direction: 'debit', amount: 401, reason: 'ทดสอบหักเกิน' })).status, 400);
  const txn = S.db.prepare("SELECT t.*, a.username FROM transactions t JOIN admins a ON a.id = t.admin_id WHERE t.type = 'adjustment' AND receiver_id = ?").get(u.id);
  assert.equal(txn.username, 'adj');
  const log = S.db.prepare("SELECT * FROM audit_logs WHERE action = 'BALANCE_ADJUST' AND target_user_id = ?").get(u.id);
  assert.match(log.description, /ก่อน 100 → หลัง 400/);
  // suspend → user cannot log in, existing session dropped
  const uc = await loginUser(S.base, u);
  assert.equal((await ac.post(`/accounts/${u.id}/status`, { status: 'suspended', reason: 'ทดสอบระงับ' })).status, 200);
  assert.equal((await uc.get('/me')).status, 401);
  const filtered = (await ac.get(`/transactions?type=adjustment&q=${u.acc}`)).data;
  assert.equal(filtered.total, 1);
});

test('admin deletes an account: its history goes, the other side of transfers stays', async () => {
  const admin = makeAdmin(S.db, 'deleter', 'deleter-pass-1');
  const ac = await loginAdmin(S.base, admin);
  const a = makeUser(S.db, { name: 'จะถูกลบ', balance: 500, cash: 100 });
  const b = makeUser(S.db, { name: 'คู่โอน', balance: 0 });
  const ca = await loginUser(S.base, a);
  assert.equal((await ca.post('/deposit', { amount: 50, pin: a.pin })).status, 200);
  assert.equal((await ca.post('/transfer', { toAccount: b.acc, amount: 200, pin: a.pin })).status, 200);
  await ac.post(`/accounts/${a.id}/adjust`, { wallet: 'account', direction: 'credit', amount: 10, reason: 'ทดสอบก่อนลบ' });
  assert.equal((await ac.post(`/accounts/${a.id}/delete`, { confirmAccountNumber: b.acc })).data.code, 'CONFIRM_MISMATCH');
  const r = await ac.post(`/accounts/${a.id}/delete`, { confirmAccountNumber: a.acc });
  assert.equal(r.status, 200);
  assert.equal(S.db.prepare('SELECT COUNT(*) n FROM users WHERE id = ?').get(a.id).n, 0);
  assert.equal(S.db.prepare('SELECT COUNT(*) n FROM ledger_entries WHERE user_id = ?').get(a.id).n, 0);
  assert.equal(S.db.prepare('SELECT COUNT(*) n FROM transactions WHERE sender_id = ? OR receiver_id = ?').get(a.id, a.id).n, 0);
  assert.equal(S.db.prepare('SELECT COUNT(*) n FROM audit_logs WHERE target_user_id = ?').get(a.id).n, 0);
  assert.equal((await ca.get('/me')).status, 401);
  // B keeps its incoming transfer and balance
  const cb = await loginUser(S.base, b);
  const hb = (await cb.get('/me/transactions')).data.items;
  assert.equal(hb.length, 1); assert.equal(hb[0].title, 'รับโอนจาก จะถูกลบ');
  assert.equal(bal(b.id).a, 20000);
  assert.ok(S.db.prepare("SELECT 1 FROM audit_logs WHERE action = 'ACCOUNT_DELETE'").get());
  assert.equal(S.db.prepare('SELECT COUNT(*) n FROM account_purge').get().n, 0);
  // protections are back on for everyone else
  assert.throws(() => S.db.prepare('DELETE FROM ledger_entries WHERE user_id = ?').run(b.id), /immutable/);
  assert.throws(() => S.db.prepare('DELETE FROM transactions').run(), /immutable/);
  assert.throws(() => S.db.prepare('UPDATE transactions SET receiver_id = NULL').run(), /immutable/);
  assert.throws(() => S.db.prepare('DELETE FROM audit_logs').run(), /immutable/);
  assert.equal((await ac.get(`/transactions?q=${b.acc}`)).status, 200);
});
