#!/usr/bin/env node
/* Generate SQL that seeds the admin credential + auth secrets in D1 kv.
   Usage: ADMIN_PIN='your-pin' node scripts/seed-admin.mjs > /tmp/seed.sql
          wrangler d1 execute tehrooni-burger --local --file=/tmp/seed.sql
   The PIN itself is never written anywhere; only its scrypt hash is emitted.
   Existing authSecret/customerAuthSecret rows are left untouched. */
import crypto from "node:crypto";

const pin = String(process.env.ADMIN_PIN || "").trim();
if (!pin) {
  console.error("Set ADMIN_PIN env var first.");
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(pin, salt, 32).toString("hex");
const adminPinHash = `${salt}:${hash}`;
const esc = (s) => `'${String(s).replace(/'/g, "''")}'`;

console.log(`INSERT INTO kv(key, value) VALUES('adminPinHash', ${esc(JSON.stringify(adminPinHash))})
  ON CONFLICT(key) DO UPDATE SET value = excluded.value;
INSERT INTO kv(key, value) VALUES('mustChangePin', 'false')
  ON CONFLICT(key) DO UPDATE SET value = excluded.value;
INSERT OR IGNORE INTO kv(key, value) VALUES('authSecret', ${esc(JSON.stringify(crypto.randomBytes(32).toString("hex")))});
INSERT OR IGNORE INTO kv(key, value) VALUES('customerAuthSecret', ${esc(JSON.stringify(crypto.randomBytes(32).toString("hex")))});`);
