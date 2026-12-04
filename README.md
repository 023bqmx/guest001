# Book Banking: ระบบธนาคารจำลอง (Digital Banking / E-Wallet Simulator)

> ระบบจำลองเพื่อการเรียนรู้ ไม่เชื่อมต่อธนาคารจริง ไม่รับฝากเงินจริง และไม่ประมวลผลการชำระเงินจริง

## Stack
- **Backend:** Node.js 22, Express 5, SQLite (better-sqlite3, WAL), bcrypt, zod, helmet, express-rate-limit
- **Frontend:** React 19 + Vite, CSS ธีมพาสเทล, ฟอนต์ Prompt, Mobile First
- **Real-time:** Server-Sent Events (แจ้งเตือน Admin และอัปเดตยอดเงินฝั่งผู้ใช้)

## เริ่มใช้งาน (Development)
```bash
npm install
cp .env.example .env            # แล้วตั้งค่า SESSION_SECRET
ADMIN_USERNAME=admin ADMIN_PASSWORD='รหัสผ่านยาวอย่างน้อย10ตัว' npm run create-admin
DEMO_PIN=482915 npm run seed-demo   # (ไม่บังคับ) ข้อมูลตัวอย่างสำหรับ Preview เท่านั้น
npm run dev        # API ที่ :3000
npm run dev:web    # หน้าเว็บที่ :5173 (proxy /api ไป :3000)
```

## Production
```bash
npm ci && npm run build
SESSION_SECRET=... npm start        # เสิร์ฟทั้ง API และหน้าเว็บที่ PORT
# หรือ Docker
docker build -t bom-bank . && docker run -p 3000:3000 -e SESSION_SECRET=... -v bom-data:/app/data bom-bank
docker run --rm -e ADMIN_USERNAME=admin -e ADMIN_PASSWORD=... -v bom-data:/app/data bom-bank node server/scripts/create-admin.js
```
ต้องรันหลัง HTTPS (reverse proxy) และตั้ง `TRUST_PROXY=1` เมื่ออยู่หลัง proxy

## ทดสอบ
```bash
npm test   # API + business rules (11 ชุดทดสอบ)
```

## โครงสร้าง
```
server/
  app.js            Express app, helmet/CSP, error handler
  config.js         อ่านค่าจาก Environment Variables
  db.js             Schema + triggers (ประวัติแก้/ลบไม่ได้)
  security.js       Session (แยก User/Admin), CSRF, RBAC, rate limit, lockout
  services/ledger.js  ฝาก / โอน / ปรับยอด (DB transaction + idempotency)
  services/notify.js  แจ้งเตือน + SSE
  routes/user.js    API ฝั่งผู้ใช้ (/api)
  routes/admin.js   API ฝั่งผู้ดูแล (/api/admin)
  scripts/          create-admin, seed-demo
web/src/            React (pages = ผู้ใช้, admin = ผู้ดูแล)
test/               node:test
```

## ฐานข้อมูล
| ตาราง | หน้าที่ |
|---|---|
| users | บัญชี, PIN hash, สถานะ, เงินในบัญชี/เงินสด (สตางค์, `CHECK >= 0`), ตัวนับ PIN ผิด |
| transactions | ธุรกรรมหลัก: type, sender, receiver, amount, admin_id, idempotency_key |
| ledger_entries | รายการของแต่ละบัญชี + ยอดคงเหลือหลังรายการ (สิ่งที่ผู้ใช้เห็นในประวัติ) |
| admins | ผู้ดูแล, password hash, role |
| account_requests | คำขอเปิดบัญชี pending / approved / rejected |
| notifications | แจ้งเตือน Admin |
| audit_logs | บันทึกการกระทำของ Admin |
| sessions | Session ฝั่ง Server |

transactions, ledger_entries และ audit_logs มี trigger ห้าม UPDATE/DELETE การแก้ยอดทำได้ด้วยรายการ Adjustment ใหม่เท่านั้น

## ความปลอดภัย
- PIN/รหัสผ่าน hash ด้วย bcrypt, ห้ามมีรหัสใน source code (Admin สร้างผ่าน env)
- Session ฝั่ง Server, cookie `httpOnly` + `SameSite=Strict` + `Secure` (production), cookie Admin ใช้ path `/api/admin` แยกจากผู้ใช้
- CSRF synchronizer token ทุกคำขอที่เปลี่ยนข้อมูล
- ล็อกบัญชี 15 นาทีเมื่อ PIN/รหัสผ่านผิด 5 ครั้ง + rate limit ต่อ IP
- ตรวจสิทธิ์ Admin ที่ Backend ทุก endpoint, ผู้ใช้เข้าถึงได้เฉพาะข้อมูลของตัวเอง
- ยอดเงินคำนวณที่ Server เท่านั้น, SQL ใช้ prepared statements, CSP ป้องกัน XSS
- ฝาก/โอน/ปรับยอดทำใน DB transaction แบบ IMMEDIATE + idempotency key กันกดซ้ำ
- ระงับบัญชีแล้ว session ของผู้ใช้ถูกลบทันที

## ต่อยอด
- แจ้งเตือนผ่าน Email/Telegram: เพิ่มใน `createNotification()` โดยอ่าน token จาก env
- ย้ายไป PostgreSQL: แทนที่ `db.js` และ `SqliteStore` โดยคง service layer เดิม

## Deploy: Netlify (หน้าเว็บ) + Railway (API + ฐานข้อมูล)
**Railway**
1. New Project → Deploy from GitHub repo นี้ (ใช้ `Dockerfile` ผ่าน `railway.json`)
2. เพิ่ม Volume mount ที่ `/app/data`
3. ตั้ง Variables: `SESSION_SECRET` (สุ่ม 64 ตัว), `DB_PATH=/app/data/bom.db`, `TRUST_PROXY=2`, `COOKIE_SECURE=true`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (สร้าง Admin คนแรกตอนเริ่มระบบครั้งแรก)
4. Generate Domain แล้วจดโดเมนไว้ เช่น `bom-api.up.railway.app`

**Netlify**
1. Import repo นี้ (build/publish อ่านจาก `netlify.toml`)
2. แก้ `BACKEND_URL` ใน `netlify.toml` เป็นโดเมน Railway แล้ว commit
3. หน้าเว็บเรียก `/api/*` ผ่าน proxy ของ Netlify จึงเป็น same-origin ทำให้ cookie และ CSRF ทำงานได้ตามปกติ
