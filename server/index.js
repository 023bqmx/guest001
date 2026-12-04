import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';

const db = openDb();

// First-run bootstrap for hosted deploys: create the first admin from env vars if none exists.
if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD && !db.prepare('SELECT 1 FROM admins LIMIT 1').get()) {
  if (process.env.ADMIN_PASSWORD.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
  db.prepare('INSERT INTO admins (username, password_hash, role) VALUES (?, ?, ?)')
    .run(process.env.ADMIN_USERNAME, bcrypt.hashSync(process.env.ADMIN_PASSWORD, config.bcryptRounds), 'superadmin');
  console.log(`Created first admin "${process.env.ADMIN_USERNAME}" from environment variables`);
}
const app = createApp(db);
const server = app.listen(config.port, () => console.log(`Book Banking simulator running on http://localhost:${config.port}`));
const shutdown = () => server.close(() => { db.close(); process.exit(0); });
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
