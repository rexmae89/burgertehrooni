# Burger Tehrooni on Cloudflare Workers

The whole site on one Worker:

- **Static site** — the existing Vite build (`../dist`) via Workers Static
  Assets (`ASSETS` binding). `/admin` → `admin.html`, unknown paths → SPA
  fallback `index.html`.
- **API** — `src/index.js` reimplements the Node API (`server/api.js` +
  `server/store.js`) endpoint-for-endpoint, same Persian messages/statuses:
  health, bootstrap, customer auth (register/login/logout/me/profile/
  change-password/orders), guest + logged-in ordering, order tracking,
  receipt view/re-upload, admin login/logout/me/pin/events(SSE)/orders/
  stats/order patch+delete/menu/addons/settings, `/uploads/*`.
- **Data** — D1 (`DB` binding), schema in `schema.sql`:
  `kv` (settings, menu overrides, custom items, addons, auth secrets,
  admin PIN hash, mustChangePin), `users`, `orders` (JSON documents),
  `uploads` + `upload_chunks` (images chunked at 500 KB because R2 is not
  enabled on the account), `events` (admin SSE feed, polled by the Worker),
  `rate_limits`.
- Password/PIN hashes keep the Node `salt:hex` scrypt format and session
  tokens keep the same HMAC structure, so migrated hashes **and existing
  logged-in sessions** keep working.

## Local test

```bash
cd cloudflare
npm install
npm run test:local   # fresh local D1 + seeded test admin + 46 integration checks
```

## Deploy (fresh, no data)

```bash
cd .. && npm run build          # build ../dist first
cd cloudflare
npx wrangler d1 create tehrooni-burger
# put the returned database_id into wrangler.toml (replace REPLACE_WITH_D1_DATABASE_ID)
npx wrangler d1 execute tehrooni-burger --remote --file=./schema.sql
ADMIN_PIN='choose-a-pin' node scripts/seed-admin.mjs > /tmp/seed.sql
npx wrangler d1 execute tehrooni-burger --remote --file=/tmp/seed.sql
npx wrangler deploy
```

Alternatively skip the seed SQL and set a secret instead — the Worker
bootstraps the admin credential from it on first request when D1 has no
admin hash yet:

```bash
npx wrangler secret put ADMIN_PIN
```

## Migrate existing data (db.json + uploads)

```bash
node scripts/migrate-from-db-json.mjs /path/to/data/db.json /path/to/data/uploads > /tmp/import.sql
npx wrangler d1 execute tehrooni-burger --remote --file=./schema.sql
npx wrangler d1 execute tehrooni-burger --remote --file=/tmp/import.sql
npx wrangler deploy
```

⚠️ `/tmp/import.sql` contains password hashes and auth secrets (that is what
preserves existing sessions). Keep it out of git and delete it after import.

Cutover notes:

- Stop taking orders on the Node site (or accept a short freeze), export
  `data/db.json` + `data/uploads`, import, deploy, verify `/api/health`,
  admin login, a test order and a receipt image, then point DNS/custom
  domain at the Worker.
- The Node site can stay up untouched as rollback until DNS is switched.

## Custom domain

Add a route/custom domain in `wrangler.toml`, e.g.:

```toml
routes = [{ pattern = "tehrooni.example.ir", custom_domain = true }]
```

Cookies automatically get `Secure` on HTTPS. Account passwords should only
be used over HTTPS (workers.dev/custom domain both qualify).
