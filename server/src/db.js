import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, DATA_DIR, UPLOAD_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS facilities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    address TEXT,
    city TEXT,
    province TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    facility_id TEXT NOT NULL REFERENCES facilities(id),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    license_number TEXT NOT NULL,
    type TEXT NOT NULL,
    capacity TEXT,
    city_code TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS waste_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    facility_id TEXT NOT NULL REFERENCES facilities(id),
    kind TEXT NOT NULL,
    occurred_at TEXT NOT NULL,
    vehicle_id TEXT REFERENCES vehicles(id),
    source_facility_id TEXT REFERENCES facilities(id),
    dest_facility_id TEXT REFERENCES facilities(id),
    unit TEXT NOT NULL DEFAULT 'M3',
    amount REAL NOT NULL DEFAULT 0,
    sorted_total REAL,
    breakdown TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS penutupan (
    id TEXT PRIMARY KEY,
    facility_id TEXT NOT NULL REFERENCES facilities(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    tanggal TEXT NOT NULL,
    luas REAL,
    files TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS gas_metan (
    id TEXT PRIMARY KEY,
    facility_id TEXT NOT NULL REFERENCES facilities(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    period TEXT NOT NULL,
    utilized INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    files TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (facility_id, period)
  );

  CREATE TABLE IF NOT EXISTS uji_lab (
    id TEXT PRIMARY KEY,
    facility_id TEXT NOT NULL REFERENCES facilities(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    tanggal TEXT NOT NULL,
    files TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_entries_facility_date ON waste_entries(facility_id, occurred_at DESC);
  CREATE INDEX IF NOT EXISTS idx_entries_kind ON waste_entries(kind);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`);

export const q = {
  all(sql, ...params) {
    return db.prepare(sql).all(...params);
  },
  get(sql, ...params) {
    return db.prepare(sql).get(...params);
  },
  run(sql, ...params) {
    return db.prepare(sql).run(...params);
  },
  exec(sql) {
    db.exec(sql);
  },
  transaction(fn) {
    db.exec('BEGIN');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};

export function isSeeded() {
  const row = q.get('SELECT COUNT(*) AS n FROM users');
  return row && row.n > 0;
}

export function saveUpload(buffer, originalName, mimetype) {
  const ext = path.extname(originalName || '').toLowerCase() || (mimetype === 'application/pdf' ? '.pdf' : '.bin');
  const safeBase = path
    .basename(originalName || 'file', path.extname(originalName || ''))
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .slice(0, 40) || 'file';
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeBase}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buffer);
  return name;
}

export function fileMeta(name, originalName, size, mimetype) {
  return {
    name,
    original_name: originalName,
    size,
    type: mimetype,
    url: `/api/files/${encodeURIComponent(name)}`,
  };
}
