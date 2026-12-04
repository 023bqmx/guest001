import bcrypt from 'bcryptjs';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { randomAccountNumber } from '../server/util.js';

export async function startServer() {
  const db = openDb(':memory:');
  const app = createApp(db);
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return { db, base, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}

/** Minimal cookie-jar HTTP client that also handles the CSRF token. */
export function client(base, prefix = '/api') {
  const jar = new Map();
  let csrf = '';
  async function req(method, path, body) {
    const headers = { 'content-type': 'application/json' };
    const full = prefix + path;
    const sendable = [...jar].filter(([, c]) => full.startsWith(c.path));
    if (sendable.length) headers.cookie = sendable.map(([k, c]) => `${k}=${c.v}`).join('; ');
    if (csrf) headers['x-csrf-token'] = csrf;
    const res = await fetch(base + prefix + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';'); const i = kv.indexOf('=');
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      const cpath = (/;\s*Path=([^;]+)/i.exec(c) || [])[1] || '/';
      if (!v || /Expires=Thu, 01 Jan 1970/.test(c)) jar.delete(k); else jar.set(k, { v, path: cpath });
    }
    const data = await res.json().catch(() => ({}));
    if (data.csrfToken) csrf = data.csrfToken;
    return { status: res.status, data };
  }
  return {
    get: (p) => req('GET', p), post: (p, b) => req('POST', p, b ?? {}),
    init: () => req('GET', '/csrf'),
    setCsrf: (t) => { csrf = t; }, jar,
  };
}

export function makeUser(db, { name = 'ทดสอบ', pin = '482915', cash = 0, balance = 0, mustChange = 0, status = 'active' } = {}) {
  const acc = randomAccountNumber();
  const info = db.prepare('INSERT INTO users (account_number, full_name, pin_hash, cash_balance, account_balance, must_change_pin, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(acc, name, bcrypt.hashSync(pin, 4), cash * 100, balance * 100, mustChange, status);
  return { id: Number(info.lastInsertRowid), acc, pin };
}

export function makeAdmin(db, username = 'boss', password = 'very-secret-pass') {
  db.prepare('INSERT INTO admins (username, password_hash, role) VALUES (?, ?, ?)').run(username, bcrypt.hashSync(password, 4), 'superadmin');
  return { username, password };
}

export async function loginUser(base, u) {
  const c = client(base);
  await c.init();
  const r = await c.post('/auth/login', { accountNumber: u.acc, pin: u.pin });
  if (r.status !== 200) throw new Error('login failed ' + JSON.stringify(r.data));
  return c;
}
export async function loginAdmin(base, a) {
  const c = client(base, '/api/admin');
  await c.init();
  const r = await c.post('/auth/login', a);
  if (r.status !== 200) throw new Error('admin login failed ' + JSON.stringify(r.data));
  return c;
}
