/** In-process pub/sub for Server-Sent Events (admin notifications + user balance refresh). */
const adminClients = new Set();
const userClients = new Map();

function send(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function attach(req, res, set) {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 5000\n\n');
  set.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); set.delete(res); });
}

export function subscribeAdmin(req, res) { attach(req, res, adminClients); }
export function subscribeUser(userId, req, res) {
  if (!userClients.has(userId)) userClients.set(userId, new Set());
  attach(req, res, userClients.get(userId));
}

export function publishAdmin(event, data) { for (const res of adminClients) send(res, event, data); }
export function publishUser(userId, event, data) {
  for (const res of userClients.get(userId) || []) send(res, event, data);
}

/** Store a notification for admins and push it in real time. Future: email/Telegram via env credentials. */
export function createNotification(db, { type, message, refType = null, refId = null }) {
  const info = db.prepare('INSERT INTO notifications (type, message, ref_type, ref_id) VALUES (?, ?, ?, ?)').run(type, message, refType, refId);
  const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(info.lastInsertRowid);
  // publish after the surrounding DB transaction commits
  setImmediate(() => publishAdmin('notification', row));
  return row;
}
