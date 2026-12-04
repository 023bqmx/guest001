// Creates (or resets the password of) an admin from environment variables. No credentials live in source code.
// Usage: ADMIN_USERNAME=admin ADMIN_PASSWORD='a-long-password' npm run create-admin
import bcrypt from 'bcryptjs';
import { openDb } from '../db.js';
import { config } from '../config.js';

const username = process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_PASSWORD;
const role = process.env.ADMIN_ROLE === 'admin' ? 'admin' : 'superadmin';
if (!username || !password) { console.error('ต้องตั้ง ADMIN_USERNAME และ ADMIN_PASSWORD'); process.exit(1); }
if (password.length < 10) { console.error('ADMIN_PASSWORD ต้องยาวอย่างน้อย 10 ตัวอักษร'); process.exit(1); }
const db = openDb();
const hash = bcrypt.hashSync(password, config.bcryptRounds);
const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
if (existing) {
  db.prepare('UPDATE admins SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?').run(hash, existing.id);
  console.log(`อัปเดตรหัสผ่านของผู้ดูแล "${username}" แล้ว`);
} else {
  db.prepare('INSERT INTO admins (username, password_hash, role) VALUES (?, ?, ?)').run(username, hash, role);
  console.log(`สร้างผู้ดูแล "${username}" (${role}) แล้ว`);
}
db.close();
