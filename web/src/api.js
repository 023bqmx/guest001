/** Fetch wrapper: same-origin cookies + per-scope CSRF token. */
const tokens = { user: '', admin: '' };
const bases = { user: '/api', admin: '/api/admin' };

export class ApiError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

async function ensureCsrf(scope) {
  if (!tokens[scope]) {
    const r = await fetch(`${bases[scope]}/csrf`, { credentials: 'same-origin' });
    tokens[scope] = (await r.json()).csrfToken;
  }
  return tokens[scope];
}

async function request(scope, method, path, body, retried = false) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRF-Token'] = await ensureCsrf(scope);
  }
  let res;
  try {
    res = await fetch(bases[scope] + path, { method, headers, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต');
  }
  const data = await res.json().catch(() => ({}));
  if (data.csrfToken) tokens[scope] = data.csrfToken;
  if (res.status === 403 && data.code === 'CSRF' && !retried) {
    tokens[scope] = '';
    return request(scope, method, path, body, true);
  }
  if (!res.ok) {
    if (res.status === 401 || data.code === 'SUSPENDED' || (res.status === 423 && scope === 'user')) tokens[scope] = '';
    throw new ApiError(res.status, data.error || 'เกิดข้อผิดพลาด', data.code);
  }
  return data;
}

const make = (scope) => ({
  get: (p) => request(scope, 'GET', p),
  post: (p, b) => request(scope, 'POST', p, b || {}),
  resetCsrf: () => { tokens[scope] = ''; },
});
export const api = make('user');
export const adminApi = make('admin');

export const newIdemKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
