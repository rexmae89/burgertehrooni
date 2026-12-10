-- Burger Tehrooni — Cloudflare D1 schema
-- Apply: wrangler d1 execute tehrooni-burger --remote --file=./schema.sql
-- Local:  wrangler d1 execute tehrooni-burger --local  --file=./schema.sql

CREATE TABLE IF NOT EXISTS kv (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id    TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  data  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

CREATE TABLE IF NOT EXISTS orders (
  id         TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  user_id    TEXT,
  created_at TEXT NOT NULL,
  data       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

-- Uploaded images (receipts / menu item photos). R2 is not enabled on the
-- account, so bytes live in D1, chunked to stay under D1 row-size limits.
CREATE TABLE IF NOT EXISTS uploads (
  filename     TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  size         INTEGER NOT NULL,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS upload_chunks (
  filename TEXT NOT NULL,
  idx      INTEGER NOT NULL,
  data     BLOB NOT NULL,
  PRIMARY KEY (filename, idx)
);

-- Admin realtime events (order:created / order:updated / ...).
-- The Worker polls this table to feed the /api/admin/events SSE stream.
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  type       TEXT NOT NULL,
  data       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_id ON events(id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_code TEXT NOT NULL,
  provider TEXT NOT NULL,
  authority TEXT,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL,
  ref_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_authority ON payments(authority);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
