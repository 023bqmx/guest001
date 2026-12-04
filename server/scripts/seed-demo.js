// Preview/testing only: creates demo accounts through the same ledger functions the app uses.
// Usage: DEMO_PIN=482915 npm run seed-demo
import bcrypt from 'bcryptjs';
import { openDb } from '../db.js';
import { config } from '../config.js';
import { randomAccountNumber, formatAccountNumber } from '../util.js';
import { recordOpening, deposit, transfer } from '../services/ledger.js';

const pin = process.env.DEMO_PIN;
if (!/^\d{6}$/.test(pin || '')) { console.error('ต้องตั้ง DEMO_PIN เป็นตัวเลข 6 หลัก'); process.exit(1); }
const db = openDb();
const hash = bcrypt.hashSync(pin, config.bcryptRounds);
const people = [['มินต์ ใบเตย', 1220000, 320000], ['ไอซ์ ฟ้าใส', 500000, 100000], ['พีช ทองสุก', 800000, 50000]];
const ids = [];
for (const [name, bal, cash] of people) {
  const acc = randomAccountNumber();
  const id = db.transaction(() => {
    const info = db.prepare('INSERT INTO users (account_number, full_name, pin_hash, cash_balance, account_balance, must_change_pin) VALUES (?, ?, ?, ?, ?, 0)').run(acc, name, hash, cash, bal);
    recordOpening(db, { userId: Number(info.lastInsertRowid), adminId: null, accountSatang: bal, cashSatang: cash });
    return Number(info.lastInsertRowid);
  })();
  ids.push(id);
  console.log(`${name}: ${formatAccountNumber(acc)}`);
}
const accOf = (id) => db.prepare('SELECT account_number FROM users WHERE id = ?').get(id).account_number;
transfer(db, ids[2], accOf(ids[0]), 25000, 'ค่าขนม');
transfer(db, ids[0], accOf(ids[1]), 40000, 'ค่าข้าว');
deposit(db, ids[0], 100000);
console.log(`PIN ของทุกบัญชีตัวอย่าง: ใช้ค่า DEMO_PIN ที่ตั้งไว้`);
db.close();
