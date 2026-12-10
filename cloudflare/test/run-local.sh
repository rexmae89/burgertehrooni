#!/usr/bin/env bash
# Local integration test: fresh local D1 + seeded test admin + wrangler dev.
set -euo pipefail
cd "$(dirname "$0")/.."
export ADMIN_PIN="${ADMIN_PIN:-246810-test}"
PORT="${PORT:-8787}"

rm -rf .wrangler/state
npx wrangler d1 execute tehrooni-burger --local --file=./schema.sql >/dev/null
ADMIN_PIN="$ADMIN_PIN" node scripts/seed-admin.mjs > /tmp/tehrooni-seed.sql
npx wrangler d1 execute tehrooni-burger --local --file=/tmp/tehrooni-seed.sql >/dev/null

npx wrangler dev --local --port "$PORT" > /tmp/tehrooni-wrangler.log 2>&1 &
WRANGLER_PID=$!
trap 'kill $WRANGLER_PID 2>/dev/null || true' EXIT

for i in $(seq 1 60); do
  if curl -s "http://127.0.0.1:$PORT/api/health" | grep -q '"ok":true'; then break; fi
  sleep 1
  if [ "$i" = 60 ]; then echo "worker did not start"; tail -50 /tmp/tehrooni-wrangler.log; exit 1; fi
done

BASE_URL="http://127.0.0.1:$PORT" ADMIN_PIN="$ADMIN_PIN" node test/integration.mjs
