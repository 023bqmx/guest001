import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('superadmin','admin')),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS account_requests (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewed_by INTEGER REFERENCES admins(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  account_number TEXT NOT NULL UNIQUE CHECK (length(account_number) = 10),
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  pin_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  cash_balance INTEGER NOT NULL DEFAULT 0 CHECK (cash_balance >= 0),
  account_balance INTEGER NOT NULL DEFAULT 0 CHECK (account_balance >= 0),
  must_change_pin INTEGER NOT NULL DEFAULT 1,
  failed_pin_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  request_id INTEGER UNIQUE REFERENCES account_requests(id),
  created_by INTEGER REFERENCES admins(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('deposit','transfer','adjustment','opening')),
  sender_id INTEGER REFERENCES users(id),
  receiver_id INTEGER REFERENCES users(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT,
  note TEXT,
  admin_id INTEGER REFERENCES admins(id),
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (sender_id IS NULL OR receiver_id IS NULL OR sender_id <> receiver_id)
);
CREATE INDEX IF NOT EXISTS idx_txn_created ON transactions(created_at DESC);

-- one row per account affected by a transaction (what the user sees in history)
CREATE TABLE IF NOT EXISTS ledger_entries (
  id INTEGER PRIMARY KEY,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('deposit','transfer_in','transfer_out','adjust_in','adjust_out','opening')),
  wallet TEXT NOT NULL CHECK (wallet IN ('account','cash')),
  amount INTEGER NOT NULL CHECK (amount <> 0),
  title TEXT NOT NULL,
  account_after INTEGER NOT NULL CHECK (account_after >= 0),
  cash_after INTEGER NOT NULL CHECK (cash_after >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger_entries(user_id, id DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  ref_type TEXT,
  ref_id INTEGER,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  admin_id INTEGER REFERENCES admins(id),
  action TEXT NOT NULL,
  target_user_id INTEGER REFERENCES users(id),
  description TEXT,
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  sess TEXT NOT NULL,
  expires INTEGER NOT NULL
);

-- financial history and audit trail are append-only
-- Exception: while a user id sits in account_purge (only inside the admin "delete account"
-- DB transaction), that account's own rows may be removed and its id detached from shared transfers.
CREATE TABLE IF NOT EXISTS account_purge (user_id INTEGER PRIMARY KEY);
DROP TRIGGER IF EXISTS trg_txn_no_update;
DROP TRIGGER IF EXISTS trg_txn_no_delete;
DROP TRIGGER IF EXISTS trg_ledger_no_delete;
DROP TRIGGER IF EXISTS trg_audit_no_delete;
CREATE TRIGGER trg_txn_no_update BEFORE UPDATE ON transactions
  WHEN NOT coalesce((
    (NEW.sender_id IS NULL AND OLD.sender_id IN (SELECT user_id FROM account_purge) OR NEW.sender_id IS OLD.sender_id)
    AND (NEW.receiver_id IS NULL AND OLD.receiver_id IN (SELECT user_id FROM account_purge) OR NEW.receiver_id IS OLD.receiver_id)
    AND NEW.id = OLD.id AND NEW.ref = OLD.ref AND NEW.type = OLD.type AND NEW.amount = OLD.amount
    AND NEW.description IS OLD.description AND NEW.note IS OLD.note AND NEW.admin_id IS OLD.admin_id
    AND NEW.idempotency_key IS OLD.idempotency_key AND NEW.created_at = OLD.created_at
    AND (NEW.sender_id IS NOT OLD.sender_id OR NEW.receiver_id IS NOT OLD.receiver_id)), 0)
  BEGIN SELECT RAISE(ABORT, 'transactions are immutable'); END;
CREATE TRIGGER trg_txn_no_delete BEFORE DELETE ON transactions
  WHEN NOT coalesce(OLD.sender_id IN (SELECT user_id FROM account_purge), 0) AND NOT coalesce(OLD.receiver_id IN (SELECT user_id FROM account_purge), 0)
  BEGIN SELECT RAISE(ABORT, 'transactions are immutable'); END;
CREATE TRIGGER IF NOT EXISTS trg_ledger_no_update BEFORE UPDATE ON ledger_entries BEGIN SELECT RAISE(ABORT, 'ledger is immutable'); END;
CREATE TRIGGER trg_ledger_no_delete BEFORE DELETE ON ledger_entries
  WHEN OLD.user_id NOT IN (SELECT user_id FROM account_purge)
  BEGIN SELECT RAISE(ABORT, 'ledger is immutable'); END;
CREATE TRIGGER IF NOT EXISTS trg_audit_no_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT, 'audit log is immutable'); END;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs
  WHEN OLD.target_user_id IS NULL OR OLD.target_user_id NOT IN (SELECT user_id FROM account_purge)
  BEGIN SELECT RAISE(ABORT, 'audit log is immutable'); END;
`;

export function openDb(file = config.dbPath) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(SCHEMA);
  return db;
}
