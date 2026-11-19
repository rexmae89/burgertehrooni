/* ============================================================
   In-memory rate limiter — no dependencies.
   Buckets are kept per key (usually "action:ip") and expire
   lazily; a single unref'd interval sweeps the map so the
   process can still exit when nothing else is running.
   ============================================================ */

const buckets = new Map();

function sweep() {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

const sweeper = setInterval(sweep, 60_000);
if (typeof sweeper.unref === "function") sweeper.unref();

export function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || "unknown";
}

export function hit(key, { windowMs, max }) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= max,
    remaining: Math.max(0, max - bucket.count),
    retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

export function reset(key) {
  buckets.delete(key);
}
