/* ============================================================
   TEHROONI BURGER — Cloudflare Worker
   Serves the Vite build via Workers Static Assets (ASSETS) and
   implements the full API (previously Node + data/db.json) on D1.
   Behavior/messages mirror server/api.js + server/store.js.
   ============================================================ */
import crypto from "node:crypto";
import { MENU, BRAND, DEFAULT_ADDONS, BRANCHES } from "../../src/data/menuData.js";

const ALL_BASE_ITEMS = Object.values(MENU).flatMap((c) => c.items);
const VALID_CATEGORIES = ["burgers", "salads", "drinks"];
const UPLOAD_CHUNK_BYTES = 500 * 1024;

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "SAMEORIGIN",
};

const ORDER_STATUS_LABELS = {
  awaiting_payment: "در انتظار تایید فیش",
  confirmed: "تایید شد — در صف آشپزخانه",
  preparing: "در حال پخت روی گریل",
  ready: "آماده تحویل / ارسال",
  completed: "تحویل داده شد",
  cancelled: "لغو شده",
};

const LOGIN_LIMIT = { windowMs: 10 * 60_000, max: 8 };
const CUSTOMER_LOGIN_LIMIT = { windowMs: 10 * 60_000, max: 8 };
const CUSTOMER_REGISTER_LIMIT = { windowMs: 10 * 60_000, max: 5 };
const ORDER_LIMIT = { windowMs: 10 * 60_000, max: 20 };
const LOOKUP_LIMIT = { windowMs: 5 * 60_000, max: 25 };

/* ---------------- generic helpers ---------------- */

function json(status, data, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function httpError(status, message, extra = {}) {
  return Object.assign(new Error(message), { status, ...extra });
}

export function normalizeDigits(str = "") {
  return String(str)
    .replace(/[۰-۹]/g, (d) => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)])
    .replace(/[٠-٩]/g, (d) => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
}

function parseCookies(request) {
  const header = request.headers.get("cookie") || "";
  const out = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

function isSecureRequest(request, url) {
  const proto = String(request.headers.get("x-forwarded-proto") || "")
    .split(",")[0]
    .trim();
  if (proto) return proto === "https";
  return url.protocol === "https:";
}

function cookieHeader(request, url, name, token, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(request, url)) parts.push("Secure");
  return parts.join("; ");
}

function isSameOriginRequest(request, url) {
  const site = String(request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = String(request.headers.get("x-forwarded-host") || url.host || "")
      .split(",")[0]
      .trim();
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

function clientIp(request) {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}

function tokenMatches(candidate, expected) {
  if (typeof candidate !== "string" || typeof expected !== "string") return false;
  if (!candidate || candidate.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected));
  } catch {
    return false;
  }
}

async function readJsonBody(request, maxBytes = 8 * 1024 * 1024) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw httpError(413, "حجم درخواست بیش از حد مجاز است.");
  }
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw httpError(400, "ساختار JSON نامعتبر است.");
  }
}

const TEHRAN_TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function tehranHourFloat(date = new Date()) {
  const parts = TEHRAN_TIME_FORMAT.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return hour + minute / 60;
}

function isStoreOpen(settings, date = new Date()) {
  if (settings?.storeOpenOverride === "open") return true;
  if (settings?.storeOpenOverride === "closed") return false;
  const hours = settings?.hours || BRAND.hours;
  const open = Number(hours?.open ?? 0);
  const close = Number(hours?.close ?? 24);
  if (!Number.isFinite(open) || !Number.isFinite(close) || open === close) return true;
  const now = tehranHourFloat(date);
  return close > open ? now >= open && now < close : now >= open || now < close;
}

function tehranDateKey(isoOrDate = new Date()) {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/* ---------------- passwords / tokens (compatible with Node version) ---------------- */

function hashPin(pin, salt = crypto.randomBytes(16).toString("hex")) {
  const clean = normalizeDigits(String(pin ?? "")).trim();
  const hash = crypto.scryptSync(clean, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPin(pin, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const derived = crypto.scryptSync(normalizeDigits(String(pin)).trim(), salt, 32);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const WEAK_PINS = new Set([
  "1234", "12345", "123456", "0000", "1111", "2222", "3333", "4444",
  "5555", "6666", "7777", "8888", "9999", "4321", "admin", "password",
]);

function isWeakPin(pin) {
  return WEAK_PINS.has(pin) || /^(\w)\1*$/.test(pin);
}

function normalizePhone(phone) {
  let clean = normalizeDigits(String(phone || "")).replace(/[^\d+]/g, "");
  if (clean.startsWith("+98")) clean = `0${clean.slice(3)}`;
  else if (clean.startsWith("0098")) clean = `0${clean.slice(4)}`;
  else if (/^98\d{10}$/.test(clean)) clean = `0${clean.slice(2)}`;
  return clean.replace(/\D/g, "");
}

function isValidMobilePhone(phone) {
  return /^09\d{9}$/.test(normalizePhone(phone));
}

function isValidIranPhone(phone) {
  return /^09\d{9}$/.test(phone) || /^0\d{9,10}$/.test(phone);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const clean = normalizeDigits(String(password ?? ""));
  const hash = crypto.scryptSync(clean, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const clean = normalizeDigits(String(password ?? ""));
  const derived = crypto.scryptSync(clean, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function validateCustomerPassword(password) {
  const clean = normalizeDigits(String(password ?? ""));
  if (clean.length < 6 || clean.length > 64) {
    throw httpError(400, "رمز عبور باید حداقل ۶ کاراکتر باشد.");
  }
  if (
    /^(.)\1+$/.test(clean) ||
    ["123456", "654321", "password", "qwerty"].includes(clean.toLowerCase())
  ) {
    throw httpError(400, "این رمز بیش از حد ساده است؛ رمز دیگری انتخاب کنید.");
  }
  return clean;
}

function signToken(secret, payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(secret, token) {
  if (!secret || !token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function createAdminToken(state) {
  return signToken(state.authSecret, {
    role: "admin",
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });
}

function isAdminAuthenticated(state, request) {
  const cookies = parseCookies(request);
  const data = verifyToken(state.authSecret, cookies.tb_admin_token || cookies.bg_admin_token);
  return Boolean(
    data && data.role === "admin" && typeof data.exp === "number" && data.exp > Date.now()
  );
}

function createCustomerToken(state, user) {
  return signToken(state.customerAuthSecret, {
    role: "customer",
    sub: user.id,
    tokenVersion: user.tokenVersion || 1,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  });
}

function sanitizeCustomer(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name || "",
    phone: user.phone || "",
    address: user.address || "",
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/* ---------------- D1 state (kv) ---------------- */

function defaultState() {
  return {
    nextOrderSeq: 1001,
    authSecret: null,
    customerAuthSecret: null,
    adminPinHash: null,
    mustChangePin: true,
    settings: {
      storeOpenOverride: "auto",
      acceptingOrders: true,
      deliveryFee: 45000,
      freeDeliveryThreshold: 0,
      estimatedPrepMinutes: 25,
      cardNumber: "",
      cardOwner: "",
      bankName: "",
      allowPayAtLocation: true,
      onlinePaymentEnabled: false,
      gatewayProvider: "",
      hours: BRAND.hours,
    },
    menuOverrides: {},
    customItems: [],
    addons: DEFAULT_ADDONS.map((a) => ({ ...a })),
  };
}

async function saveKv(env, entries) {
  const stmts = Object.entries(entries).map(([key, value]) =>
    env.DB.prepare(
      "INSERT INTO kv(key, value) VALUES(?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, JSON.stringify(value ?? null))
  );
  if (stmts.length) await env.DB.batch(stmts);
}

let legacyCheckedHash = null;

async function loadState(env) {
  const state = defaultState();
  const { results } = await env.DB.prepare("SELECT key, value FROM kv").all();
  const kv = {};
  for (const row of results || []) {
    try {
      kv[row.key] = JSON.parse(row.value);
    } catch {
      kv[row.key] = row.value;
    }
  }
  if (kv.settings && typeof kv.settings === "object") {
    state.settings = {
      ...state.settings,
      ...kv.settings,
      hours: { ...state.settings.hours, ...(kv.settings.hours || {}) },
    };
  }
  if (kv.menuOverrides && typeof kv.menuOverrides === "object") state.menuOverrides = kv.menuOverrides;
  if (Array.isArray(kv.customItems)) state.customItems = kv.customItems;
  if (Array.isArray(kv.addons) && kv.addons.length > 0) state.addons = kv.addons;
  if (typeof kv.authSecret === "string" && kv.authSecret) state.authSecret = kv.authSecret;
  if (typeof kv.customerAuthSecret === "string" && kv.customerAuthSecret)
    state.customerAuthSecret = kv.customerAuthSecret;
  if (typeof kv.adminPinHash === "string" && kv.adminPinHash) state.adminPinHash = kv.adminPinHash;
  if (typeof kv.mustChangePin === "boolean") state.mustChangePin = kv.mustChangePin;
  if (typeof kv.nextOrderSeq === "number") state.nextOrderSeq = kv.nextOrderSeq;

  const toPersist = {};
  if (!state.authSecret) {
    state.authSecret = crypto.randomBytes(32).toString("hex");
    toPersist.authSecret = state.authSecret;
  }
  if (!state.customerAuthSecret) {
    state.customerAuthSecret = crypto.randomBytes(32).toString("hex");
    toPersist.customerAuthSecret = state.customerAuthSecret;
  }

  // Admin credential bootstrap (mirrors ensureAdminCredentials in store.js,
  // minus the INITIAL_ADMIN_PIN.txt file which has no Worker equivalent).
  const envPin = normalizeDigits(String(env.ADMIN_PIN || "")).trim();
  let adminUsable = Boolean(state.adminPinHash);
  if (adminUsable && legacyCheckedHash !== state.adminPinHash) {
    legacyCheckedHash = state.adminPinHash;
    if (verifyPin("1234", state.adminPinHash)) adminUsable = false;
  } else if (adminUsable && legacyCheckedHash === state.adminPinHash) {
    // Already checked this hash in this isolate; if it was legacy it would
    // have been replaced/cleared below on that first pass.
    adminUsable = true;
  }
  if (!adminUsable) {
    if (envPin) {
      state.adminPinHash = hashPin(envPin);
      state.mustChangePin = false;
      legacyCheckedHash = state.adminPinHash;
      toPersist.adminPinHash = state.adminPinHash;
      toPersist.mustChangePin = false;
    } else if (state.adminPinHash) {
      // Legacy default hash with no ADMIN_PIN secret: disable until seeded.
      state.adminPinHash = null;
      state.mustChangePin = true;
      toPersist.adminPinHash = null;
      toPersist.mustChangePin = true;
    }
  }

  if (Object.keys(toPersist).length) await saveKv(env, toPersist);
  return state;
}

/* ---------------- D1 users / orders ---------------- */

async function getUserByPhone(env, phone) {
  const row = await env.DB.prepare("SELECT data FROM users WHERE phone = ?1")
    .bind(normalizePhone(phone))
    .first();
  return row ? JSON.parse(row.data) : null;
}

async function getUserById(env, id) {
  if (!id) return null;
  const row = await env.DB.prepare("SELECT data FROM users WHERE id = ?1").bind(id).first();
  return row ? JSON.parse(row.data) : null;
}

async function saveUser(env, user) {
  await env.DB.prepare(
    "INSERT INTO users(id, phone, data) VALUES(?1, ?2, ?3) " +
      "ON CONFLICT(id) DO UPDATE SET phone = excluded.phone, data = excluded.data"
  )
    .bind(user.id, user.phone, JSON.stringify(user))
    .run();
}

async function getCustomer(env, state, request) {
  const cookies = parseCookies(request);
  const data = verifyToken(state.customerAuthSecret, cookies.tb_customer_token);
  if (!data || data.role !== "customer") return null;
  if (typeof data.exp !== "number" || data.exp <= Date.now()) return null;
  const user = await getUserById(env, data.sub);
  if (!user || (user.tokenVersion || 1) !== data.tokenVersion) return null;
  return user;
}

async function saveOrder(env, order) {
  await env.DB.prepare(
    "INSERT INTO orders(id, order_code, user_id, created_at, data) VALUES(?1, ?2, ?3, ?4, ?5) " +
      "ON CONFLICT(id) DO UPDATE SET order_code = excluded.order_code, " +
      "user_id = excluded.user_id, created_at = excluded.created_at, data = excluded.data"
  )
    .bind(order.id, order.orderCode, order.userId || null, order.createdAt, JSON.stringify(order))
    .run();
}

async function findOrderByCode(env, codeParam) {
  let raw = String(codeParam || "");
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* keep raw */
  }
  const norm = normalizeDigits(raw).replace(/^#+/, "").trim().toUpperCase();
  const target = norm.startsWith("TB-") ? norm : `TB-${norm}`;
  const row = await env.DB.prepare(
    "SELECT data FROM orders WHERE order_code = ?1 OR id = ?2 LIMIT 1"
  )
    .bind(target, codeParam)
    .first();
  return row ? JSON.parse(row.data) : null;
}

async function findOrderByIdOrCode(env, id) {
  const row = await env.DB.prepare(
    "SELECT data FROM orders WHERE id = ?1 OR order_code = ?1 LIMIT 1"
  )
    .bind(id)
    .first();
  return row ? JSON.parse(row.data) : null;
}

async function listOrders(env) {
  const { results } = await env.DB.prepare(
    "SELECT data FROM orders ORDER BY created_at DESC, order_code DESC"
  ).all();
  return (results || []).map((r) => JSON.parse(r.data));
}

async function listUserOrders(env, userId, limit = 50) {
  const { results } = await env.DB.prepare(
    "SELECT data FROM orders WHERE user_id = ?1 ORDER BY created_at DESC, order_code DESC LIMIT ?2"
  )
    .bind(userId, limit)
    .all();
  return (results || []).map((r) => JSON.parse(r.data));
}

async function attachTrackedOrders(env, user, trackedOrders) {
  if (!user || !Array.isArray(trackedOrders)) return 0;
  let attached = 0;
  for (const entry of trackedOrders.slice(0, 12)) {
    const code = String(entry?.orderCode || "").trim().toUpperCase();
    const token = String(entry?.trackingToken || "");
    if (!code || !token) continue;
    const order = await findOrderByCode(env, code);
    if (!order || !tokenMatches(token, order.trackingToken)) continue;
    if (!order.userId) {
      order.userId = user.id;
      await saveOrder(env, order);
      attached += 1;
    }
  }
  return attached;
}

const ORDER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function createOrderCode(env) {
  for (let attempt = 0; attempt < 60; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += ORDER_CODE_ALPHABET[crypto.randomInt(ORDER_CODE_ALPHABET.length)];
    }
    const candidate = `TB-${code}`;
    const row = await env.DB.prepare("SELECT id FROM orders WHERE order_code = ?1")
      .bind(candidate)
      .first();
    if (!row) return candidate;
  }
  return `TB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

/* ---------------- D1 rate limits / events ---------------- */

async function rateHit(env, key, { windowMs, max }) {
  const now = Date.now();
  const resetAt = now + windowMs;
  const row = await env.DB.prepare(
    "INSERT INTO rate_limits(key, count, reset_at) VALUES(?1, 1, ?2) " +
      "ON CONFLICT(key) DO UPDATE SET " +
      "count = CASE WHEN rate_limits.reset_at <= ?3 THEN 1 ELSE rate_limits.count + 1 END, " +
      "reset_at = CASE WHEN rate_limits.reset_at <= ?3 THEN ?2 ELSE rate_limits.reset_at END " +
      "RETURNING count, reset_at"
  )
    .bind(key, resetAt, now)
    .first();
  const count = row?.count ?? 1;
  const effectiveReset = row?.reset_at ?? resetAt;
  return {
    allowed: count <= max,
    remaining: Math.max(0, max - count),
    retryAfterSec: Math.max(1, Math.ceil((effectiveReset - now) / 1000)),
  };
}

async function rateReset(env, key) {
  await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?1").bind(key).run();
}

function tooManyRequests(limit, message) {
  return json(429, { error: message }, { "Retry-After": String(limit.retryAfterSec) });
}

async function broadcastEvent(env, type, data) {
  try {
    await env.DB.prepare("INSERT INTO events(type, data, created_at) VALUES(?1, ?2, ?3)")
      .bind(type, JSON.stringify(data), new Date().toISOString())
      .run();
  } catch {
    /* events are best-effort; never fail the main operation */
  }
}

/* ---------------- D1 uploads (chunked, R2 not enabled) ---------------- */

async function saveUpload(env, filename, bytes, contentType) {
  const stmts = [
    env.DB.prepare("DELETE FROM upload_chunks WHERE filename = ?1").bind(filename),
    env.DB.prepare(
      "INSERT INTO uploads(filename, content_type, size, created_at) VALUES(?1, ?2, ?3, ?4) " +
        "ON CONFLICT(filename) DO UPDATE SET content_type = excluded.content_type, " +
        "size = excluded.size, created_at = excluded.created_at"
    ).bind(filename, contentType, bytes.length, new Date().toISOString()),
  ];
  for (let idx = 0, off = 0; off < bytes.length; idx++, off += UPLOAD_CHUNK_BYTES) {
    const chunk = bytes.subarray(off, Math.min(bytes.length, off + UPLOAD_CHUNK_BYTES));
    stmts.push(
      env.DB.prepare("INSERT INTO upload_chunks(filename, idx, data) VALUES(?1, ?2, ?3)").bind(
        filename,
        idx,
        chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength)
      )
    );
  }
  await env.DB.batch(stmts);
}

async function getUpload(env, filename) {
  const meta = await env.DB.prepare(
    "SELECT content_type, size FROM uploads WHERE filename = ?1"
  )
    .bind(filename)
    .first();
  if (!meta) return null;
  const { results } = await env.DB.prepare(
    "SELECT data FROM upload_chunks WHERE filename = ?1 ORDER BY idx ASC"
  )
    .bind(filename)
    .all();
  const parts = (results || []).map((r) =>
    r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : new Uint8Array(r.data || [])
  );
  const total = parts.reduce((s, p) => s + p.length, 0);
  const bytes = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    bytes.set(p, off);
    off += p.length;
  }
  return { bytes, contentType: meta.content_type, size: meta.size };
}

async function deleteUpload(env, filename) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM upload_chunks WHERE filename = ?1").bind(filename),
    env.DB.prepare("DELETE FROM uploads WHERE filename = ?1").bind(filename),
  ]);
}

async function saveImageDataUrl(env, dataUrl, prefix = "receipt") {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw httpError(400, "فرمت تصویر معتبر نیست (فقط JPG، PNG یا WEBP مجاز است).");
  }
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buf = Buffer.from(match[2], "base64");
  if (buf.length > 5 * 1024 * 1024) {
    throw httpError(400, "حجم تصویر نباید بیشتر از ۵ مگابایت باشد.");
  }
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const contentType =
    ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  await saveUpload(env, filename, new Uint8Array(buf), contentType);
  return `/uploads/${filename}`;
}

function uploadFilenameFromUrl(url) {
  if (!url || typeof url !== "string") return null;
  const name = url.split("/").pop();
  return name || null;
}

async function cleanupOrderReceipt(env, receiptUrl) {
  if (!receiptUrl || typeof receiptUrl !== "string" || !receiptUrl.startsWith("/uploads/receipt-"))
    return;
  const filename = uploadFilenameFromUrl(receiptUrl);
  if (filename) await deleteUpload(env, filename).catch(() => {});
}

async function cleanupUnusedFoodUpload(env, state, imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string" || !imageUrl.startsWith("/uploads/item-")) return;
  const stillUsedInCustom = (state.customItems || []).some((i) => i.image === imageUrl);
  const stillUsedInOverrides = Object.values(state.menuOverrides || {}).some(
    (ov) => ov?.image === imageUrl
  );
  if (stillUsedInCustom || stillUsedInOverrides) return;
  const filename = uploadFilenameFromUrl(imageUrl);
  if (filename) await deleteUpload(env, filename).catch(() => {});
}

function uploadResponse(upload, cacheControl) {
  return new Response(upload.bytes, {
    status: 200,
    headers: {
      "Content-Type": upload.contentType,
      "Cache-Control": cacheControl,
      ...SECURITY_HEADERS,
    },
  });
}

/* ---------------- sanitizers / menu resolution ---------------- */

function publicSettings(settings) {
  return {
    storeOpenOverride: settings.storeOpenOverride,
    acceptingOrders: settings.acceptingOrders,
    deliveryFee: settings.deliveryFee,
    freeDeliveryThreshold: settings.freeDeliveryThreshold,
    estimatedPrepMinutes: settings.estimatedPrepMinutes,
    cardNumber: settings.cardNumber,
    cardOwner: settings.cardOwner,
    bankName: settings.bankName,
    allowPayAtLocation: settings.allowPayAtLocation,
    onlinePaymentEnabled: Boolean(settings.onlinePaymentEnabled),
    gatewayProvider: settings.gatewayProvider || "",
    hours: settings.hours,
  };
}

function sanitizeFoodImageUrl(url) {
  if (url === null || url === "") return null;
  if (typeof url !== "string") return undefined;
  const clean = url.trim();
  if (/^\/items\/[a-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(clean)) return clean;
  if (/^\/uploads\/item-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/i.test(clean)) return clean;
  return undefined;
}

function sanitizeArt(art, fallbackKind = "burger") {
  const validKinds = ["burger", "salad", "fries", "shake", "drink", "chicken", "sandwich", "sauce"];
  if (!art || typeof art !== "object") return { kind: fallbackKind };
  const kind = validKinds.includes(art.kind) ? art.kind : fallbackKind;
  const out = { kind };
  if (typeof art.extra === "string" && ["cheese", "bacon", "mushroom", "chili", "chicken"].includes(art.extra)) {
    out.extra = art.extra;
  } else if (art.extra === null) {
    out.extra = null;
  }
  if (typeof art.sauce === "string" && /^#[0-9a-fA-F]{3,8}$/.test(art.sauce)) out.sauce = art.sauce;
  if (art.patty === "chicken") out.patty = "chicken";
  if (typeof art.flavor === "string" && ["vanilla", "choco", "strawberry"].includes(art.flavor)) out.flavor = art.flavor;
  if (typeof art.variant === "string" && ["cola", "sprite", "doogh", "water"].includes(art.variant)) out.variant = art.variant;
  return out;
}

function sanitizeBadge(badge) {
  if (badge === null) return null;
  if (!badge || typeof badge !== "object") return undefined;
  const label = String(badge.label || "").trim().slice(0, 24);
  if (!label) return null;
  const type = ["signature", "hot", "spicy"].includes(badge.type) ? badge.type : "hot";
  return { label, type };
}

function sanitizeIngredients(ingredients) {
  if (!Array.isArray(ingredients)) return undefined;
  return ingredients.map((s) => String(s || "").trim().slice(0, 60)).filter(Boolean).slice(0, 12);
}

function sanitizeMoods(moods) {
  if (!Array.isArray(moods)) return undefined;
  const valid = ["signature", "steak", "spicy", "cheese", "smoky", "bacon", "mushroom", "chicken", "classic"];
  const filtered = moods.filter((m) => valid.includes(m));
  return filtered.length > 0 ? filtered : ["classic"];
}

function categoryDefaultKind(category) {
  if (category === "salads") return "salad";
  if (category === "drinks") return "drink";
  return "burger";
}

function resolveBranch(branchId) {
  return BRANCHES.find((b) => b.id === branchId) || BRANCHES[0];
}

function isBaseMenuItem(id) {
  return ALL_BASE_ITEMS.some((i) => i.id === id);
}

function resolveAddon(state, addonId) {
  const list = Array.isArray(state.addons) ? state.addons : DEFAULT_ADDONS;
  const found = list.find((a) => a.id === addonId);
  if (!found || found.available === false) return null;
  return { id: found.id, name: found.name, price: Number(found.price) || 0 };
}

function resolveMenuItem(state, rawId) {
  const overrides = state.menuOverrides || {};
  const customItems = state.customItems || [];
  const isDouble = typeof rawId === "string" && rawId.endsWith("-double");
  const baseId = isDouble ? rawId.slice(0, -"-double".length) : rawId;
  const base = ALL_BASE_ITEMS.find((i) => i.id === baseId) || customItems.find((i) => i.id === baseId);
  if (!base) return null;
  const ov = overrides[baseId] || {};
  const available = (ov.available ?? base.available) !== false;
  const itemName = typeof ov.name === "string" && ov.name.trim() ? ov.name.trim() : base.name;
  const basePrice = typeof ov.price === "number" && ov.price > 0 ? ov.price : base.price;
  const dblPrice =
    ov.doublePrice === null
      ? null
      : typeof ov.doublePrice === "number" && ov.doublePrice > 0
      ? ov.doublePrice
      : base.doublePrice ?? null;
  if (isDouble) {
    if (!dblPrice) return null;
    return { id: rawId, baseId, name: `${itemName} (دبل)`, price: dblPrice, isDouble: true, available };
  }
  return { id: baseId, baseId, name: itemName, price: basePrice, isDouble: false, available };
}

function sanitizeOrderForCustomer(order, fullAccess = false) {
  if (fullAccess) return order;
  const maskedPhone = order.customerPhone
    ? `${order.customerPhone.slice(0, 4)}***${order.customerPhone.slice(-2)}`
    : "";
  return {
    id: order.id,
    orderCode: order.orderCode,
    branchId: order.branchId || "central",
    branchName: order.branchName || BRANCHES[0].shortName,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    orderType: order.orderType,
    tableNumber: order.tableNumber,
    pickupTime: order.pickupTime,
    customerName: order.customerName,
    customerPhone: maskedPhone,
    address: order.address ? "ثبت‌شده (محرمانه)" : "",
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    hasReceipt: Boolean(order.receiptImageUrl),
    status: order.status,
    rejectReason: order.rejectReason,
    estimatedPrepMinutes: order.estimatedPrepMinutes,
    statusHistory: order.statusHistory,
  };
}

/* ---------------- API ---------------- */

async function handleUploads(request, env, state, url) {
  const filename = url.pathname.split("/").pop() || "";
  if (!/^(receipt|item)-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
    return json(404, { error: "فایل یافت نشد." });
  }
  if (filename.startsWith("receipt-") && !isAdminAuthenticated(state, request)) {
    return json(403, { error: "دسترسی به تصویر فیش مجاز نیست." });
  }
  const upload = await getUpload(env, filename);
  if (!upload) return json(404, { error: "فایل یافت نشد." });
  return uploadResponse(upload, "public, max-age=604800");
}

async function handleApi(request, env, url) {
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const state = await loadState(env);

  if (method === "GET" && pathname === "/api/health") {
    return json(200, { ok: true, time: new Date().toISOString() });
  }

  if (method === "GET" && pathname === "/api/bootstrap") {
    return json(200, {
      settings: publicSettings(state.settings),
      menuOverrides: state.menuOverrides || {},
      customItems: state.customItems || [],
      addons: state.addons || [],
    });
  }

  /* ---- customer accounts ---- */
  if (method === "POST" && pathname === "/api/auth/register") {
    const body = await readJsonBody(request, 64 * 1024);
    const phone = normalizePhone(body.phone || "");
    const rate = await rateHit(env, `customer-register:${clientIp(request)}:${phone}`, CUSTOMER_REGISTER_LIMIT);
    if (!rate.allowed) return tooManyRequests(rate, "تلاش‌های ثبت‌نام بیش از حد مجاز است. ده دقیقه بعد دوباره تلاش کنید.");
    const name = String(body.name || "").trim().slice(0, 60);
    if (name.length < 2) return json(400, { error: "لطفاً نام خود را وارد کنید." });
    if (!isValidMobilePhone(phone)) return json(400, { error: "لطفاً شماره موبایل ۱۱ رقمی معتبر وارد کنید." });
    const password = validateCustomerPassword(body.password || "");
    if (await getUserByPhone(env, phone)) {
      return json(409, {
        error: "با این شماره موبایل قبلاً حساب ساخته شده است؛ وارد حساب شوید.",
        code: "PHONE_ALREADY_REGISTERED",
      });
    }
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomUUID(),
      name,
      phone,
      passwordHash: hashPassword(password),
      address: String(body.address || "").trim().slice(0, 260),
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await saveUser(env, user);
    } catch (e) {
      if (String(e?.message || e).toLowerCase().includes("unique")) {
        return json(409, {
          error: "با این شماره موبایل قبلاً حساب ساخته شده است؛ وارد حساب شوید.",
          code: "PHONE_ALREADY_REGISTERED",
        });
      }
      throw e;
    }
    const attachedOrders = await attachTrackedOrders(env, user, body.trackedOrders);
    const token = createCustomerToken(state, user);
    return json(
      201,
      { ok: true, customer: sanitizeCustomer(user), attachedOrders },
      { "Set-Cookie": cookieHeader(request, url, "tb_customer_token", token, 30 * 24 * 3600) }
    );
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    const body = await readJsonBody(request, 64 * 1024);
    const phone = normalizePhone(body.phone || "");
    const loginKey = `customer-login:${clientIp(request)}:${phone}`;
    const rate = await rateHit(env, loginKey, CUSTOMER_LOGIN_LIMIT);
    if (!rate.allowed) return tooManyRequests(rate, "تلاش‌های ورود بیش از حد مجاز است. ده دقیقه بعد دوباره تلاش کنید.");
    const user = await getUserByPhone(env, phone);
    if (!user || !verifyPassword(body.password || "", user.passwordHash)) {
      return json(401, { error: "شماره موبایل یا رمز عبور اشتباه است." });
    }
    await rateReset(env, loginKey);
    const attachedOrders = await attachTrackedOrders(env, user, body.trackedOrders);
    const token = createCustomerToken(state, user);
    return json(
      200,
      { ok: true, customer: sanitizeCustomer(user), attachedOrders },
      { "Set-Cookie": cookieHeader(request, url, "tb_customer_token", token, 30 * 24 * 3600) }
    );
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    return json(200, { ok: true }, { "Set-Cookie": cookieHeader(request, url, "tb_customer_token", "", 0) });
  }

  if (method === "GET" && pathname === "/api/auth/me") {
    const user = await getCustomer(env, state, request);
    return json(200, { authenticated: Boolean(user), customer: sanitizeCustomer(user) });
  }

  if (method === "PATCH" && pathname === "/api/auth/profile") {
    const user = await getCustomer(env, state, request);
    if (!user) return json(401, { error: "لطفاً وارد حساب شوید." });
    const body = await readJsonBody(request, 64 * 1024);
    const name = String(body.name ?? user.name ?? "").trim().slice(0, 60);
    if (name.length < 2) return json(400, { error: "لطفاً نام خود را وارد کنید." });
    user.name = name;
    user.address = String(body.address ?? user.address ?? "").trim().slice(0, 260);
    user.updatedAt = new Date().toISOString();
    await saveUser(env, user);
    return json(200, { ok: true, customer: sanitizeCustomer(user) });
  }

  if (method === "POST" && pathname === "/api/auth/change-password") {
    const user = await getCustomer(env, state, request);
    if (!user) return json(401, { error: "لطفاً وارد حساب شوید." });
    const body = await readJsonBody(request, 64 * 1024);
    if (!verifyPassword(body.currentPassword || "", user.passwordHash)) {
      return json(400, { error: "رمز فعلی درست نیست." });
    }
    const password = validateCustomerPassword(body.newPassword || "");
    user.passwordHash = hashPassword(password);
    user.tokenVersion = (user.tokenVersion || 1) + 1;
    user.updatedAt = new Date().toISOString();
    await saveUser(env, user);
    const token = createCustomerToken(state, user);
    return json(
      200,
      { ok: true, customer: sanitizeCustomer(user) },
      { "Set-Cookie": cookieHeader(request, url, "tb_customer_token", token, 30 * 24 * 3600) }
    );
  }

  if (method === "GET" && pathname === "/api/auth/orders") {
    const user = await getCustomer(env, state, request);
    if (!user) return json(401, { error: "لطفاً وارد حساب شوید." });
    const orders = (await listUserOrders(env, user.id, 50)).map((o) => sanitizeOrderForCustomer(o, true));
    return json(200, { orders });
  }

  /* ---- create order ---- */
  if (method === "POST" && pathname === "/api/orders") {
    const rate = await rateHit(env, `order:${clientIp(request)}`, ORDER_LIMIT);
    if (!rate.allowed) {
      return tooManyRequests(rate, "تعداد سفارش‌های ثبت‌شده از این دستگاه بیش از حد مجاز است. لطفاً چند دقیقه بعد تلاش کنید یا تلفنی تماس بگیرید.");
    }
    if (!state.settings.acceptingOrders) {
      return json(403, { error: "در حال حاضر ثبت سفارش آنلاین موقتاً متوقف شده است. لطفاً تلفنی تماس بگیرید." });
    }
    if (!isStoreOpen(state.settings)) {
      return json(403, { error: "ساعت کاری رستوران تمام شده است؛ ثبت سفارش آنلاین فقط در ساعات کاری فعال است. لطفاً تلفنی سفارش دهید." });
    }
    const body = await readJsonBody(request);
    const orderType = body.orderType;
    if (!["dine_in", "pickup", "delivery"].includes(orderType)) {
      return json(400, { error: "نوع سفارش نامعتبر است." });
    }
    const customer = await getCustomer(env, state, request);
    const branch = resolveBranch(body.branchId);
    const tableNumber = normalizeDigits(body.tableNumber || "").trim().slice(0, 12);
    const customerName = String(body.customerName || customer?.name || "").trim().slice(0, 60);
    const customerPhone = normalizePhone(body.customerPhone || customer?.phone || "").slice(0, 20);
    const address = String(body.address || customer?.address || "").trim().slice(0, 260);
    const pickupTime = String(body.pickupTime || "فوری (حدود ۲۵ دقیقه)").trim().slice(0, 40);
    const notes = String(body.notes || "").trim().slice(0, 300);

    if (orderType === "dine_in" && !tableNumber) return json(400, { error: "لطفاً شماره میز خود را وارد کنید." });
    if (orderType === "pickup") {
      if (!customerName) return json(400, { error: "لطفاً نام خود را وارد کنید." });
      if (!isValidIranPhone(customerPhone)) return json(400, { error: "لطفاً شماره تماس معتبر (مثلاً ۰۹۱۴...) وارد کنید." });
    }
    if (orderType === "delivery") {
      if (!customerName) return json(400, { error: "لطفاً نام تحویل‌گیرنده را وارد کنید." });
      if (!isValidIranPhone(customerPhone)) return json(400, { error: "لطفاً شماره موبایل ۱۱ رقمی معتبر (مثلاً ۰۹۱۴...) وارد کنید." });
      if (address.length < 5) return json(400, { error: "لطفاً آدرس دقیق ارسال در اردبیل را وارد کنید." });
    }
    if (!Array.isArray(body.items) || body.items.length === 0) return json(400, { error: "سبد سفارش خالی است." });
    if (body.items.length > 40) return json(400, { error: "تعداد خطوط سفارش بیش از حد مجاز است." });

    const resolvedItems = [];
    let subtotal = 0;
    let totalQty = 0;
    for (const line of body.items) {
      const qty = Math.max(1, Math.min(50, Math.floor(Number(line.qty) || 1)));
      totalQty += qty;
      if (totalQty > 200) return json(400, { error: "تعداد اقلام سفارش بیش از حد مجاز است." });
      const item = resolveMenuItem(state, line.id);
      if (!item) return json(400, { error: `آیتم نامعتبر در سبد: ${line.id}` });
      if (!item.available) return json(400, { error: `متاسفانه «${item.name}» در حال حاضر ناموجود است.` });
      const uniqueAddonIds = [...new Set(Array.isArray(line.addonIds) ? line.addonIds : [])].slice(0, 3);
      const resolvedAddons = [];
      let addonsPrice = 0;
      for (const aid of uniqueAddonIds) {
        const addon = resolveAddon(state, aid);
        if (addon) {
          resolvedAddons.push(addon);
          addonsPrice += addon.price;
        }
      }
      const unitPrice = item.price + addonsPrice;
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      resolvedItems.push({
        id: item.id, baseId: item.baseId, name: item.name, qty,
        basePrice: item.price, addons: resolvedAddons, unitPrice, lineTotal, isDouble: item.isDouble,
      });
    }

    const paymentMethod = ["pay_at_location", "online_gateway"].includes(body.paymentMethod)
      ? body.paymentMethod
      : "card_to_card";
    if (paymentMethod === "online_gateway" && !state.settings.onlinePaymentEnabled) {
      return json(400, { error: "پرداخت آنلاین هنوز فعال نشده است.", code: "GATEWAY_NOT_CONFIGURED" });
    }
    if (paymentMethod === "pay_at_location" && !state.settings.allowPayAtLocation) {
      return json(400, { error: "در حال حاضر فقط پرداخت کارت‌به‌کارت فعال است." });
    }
    if (paymentMethod === "card_to_card" && !String(state.settings.cardNumber || "").trim()) {
      return json(400, { error: "پرداخت کارت‌به‌کارت هنوز تنظیم نشده است؛ لطفاً «پرداخت در محل» را انتخاب کنید یا تلفنی سفارش دهید." });
    }

    let receiptImageUrl = null;
    const receiptRefCode = normalizeDigits(body.receiptRefCode || "").trim().slice(0, 32);
    if (body.receiptImageDataUrl) {
      receiptImageUrl = await saveImageDataUrl(env, body.receiptImageDataUrl, "receipt");
    }
    if (paymentMethod === "card_to_card" && !receiptImageUrl && !receiptRefCode) {
      return json(400, { error: "برای ثبت سفارش کارت‌به‌کارت، تصویر فیش واریزی یا شماره پیگیری / ۴ رقم آخر کارت را وارد کنید." });
    }

    let deliveryFee = 0;
    if (orderType === "delivery") {
      const freeThreshold = Number(state.settings.freeDeliveryThreshold) || 0;
      deliveryFee = freeThreshold > 0 && subtotal >= freeThreshold ? 0 : Number(state.settings.deliveryFee) || 0;
    }
    const total = subtotal + deliveryFee;
    const now = new Date().toISOString();
    const orderCode = await createOrderCode(env);
    const trackingToken = crypto.randomBytes(12).toString("hex");
    const initialStatus = paymentMethod === "pay_at_location" ? "confirmed" : "awaiting_payment";
    const initialPaymentStatus =
      paymentMethod === "card_to_card"
        ? "pending_verification"
        : paymentMethod === "online_gateway"
          ? "pending_payment"
          : "pay_on_delivery";

    const order = {
      id: crypto.randomUUID(),
      orderCode,
      trackingToken,
      userId: customer?.id || null,
      branchId: branch.id,
      branchName: branch.shortName,
      createdAt: now,
      updatedAt: now,
      orderType,
      tableNumber: orderType === "dine_in" ? tableNumber : "",
      pickupTime: orderType === "pickup" ? pickupTime : "",
      customerName: customerName || (orderType === "dine_in" ? `میز ${tableNumber}` : "مشتری طهرونی"),
      customerPhone,
      address: orderType === "delivery" ? address : "",
      notes,
      items: resolvedItems,
      subtotal,
      deliveryFee,
      total,
      paymentMethod,
      paymentStatus: initialPaymentStatus,
      receiptImageUrl,
      receiptRefCode,
      status: initialStatus,
      rejectReason: null,
      estimatedPrepMinutes: state.settings.estimatedPrepMinutes || 25,
      statusHistory: [{ status: initialStatus, at: now, label: ORDER_STATUS_LABELS[initialStatus] }],
    };

    if (customer) {
      let profileChanged = false;
      if (customerName && customer.name !== customerName) { customer.name = customerName; profileChanged = true; }
      if (orderType === "delivery" && address && customer.address !== address) { customer.address = address; profileChanged = true; }
      if (profileChanged) {
        customer.updatedAt = now;
        await saveUser(env, customer);
      }
    }

    await saveOrder(env, order);
    await broadcastEvent(env, "order:created", { order });
    return json(201, { order, trackingToken });
  }

  /* ---- track single order ---- */
  const orderGetMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (method === "GET" && orderGetMatch) {
    const rate = await rateHit(env, `lookup:${clientIp(request)}`, LOOKUP_LIMIT);
    if (!rate.allowed) return tooManyRequests(rate, "تعداد جستجوی سفارش بیش از حد مجاز است. لطفاً چند دقیقه بعد تلاش کنید.");
    const order = await findOrderByCode(env, orderGetMatch[1]);
    if (!order) return json(404, { error: "سفارشی با این کد پیگیری پیدا نشد." });
    const customer = await getCustomer(env, state, request);
    const fullAccess =
      isAdminAuthenticated(state, request) ||
      tokenMatches(url.searchParams.get("token"), order.trackingToken) ||
      Boolean(customer && order.userId === customer.id);
    if (!fullAccess) {
      return json(403, { error: "برای دیدن وضعیت این سفارش باید از همان دستگاهی که سفارش ثبت شده استفاده کنید. اگر دستگاه را عوض کرده‌اید، با شعبه تماس بگیرید." });
    }
    return json(200, { order: sanitizeOrderForCustomer(order, fullAccess) });
  }

  /* ---- receipt view / re-upload ---- */
  const receiptMatch = pathname.match(/^\/api\/orders\/([^/]+)\/receipt$/);
  if (method === "GET" && receiptMatch) {
    const order = await findOrderByCode(env, receiptMatch[1]);
    if (!order) return json(404, { error: "سفارش پیدا نشد." });
    const customer = await getCustomer(env, state, request);
    const allowed =
      isAdminAuthenticated(state, request) ||
      tokenMatches(url.searchParams.get("token"), order.trackingToken) ||
      Boolean(customer && order.userId === customer.id);
    if (!allowed) return json(403, { error: "دسترسی به تصویر فیش مجاز نیست." });
    if (!order.receiptImageUrl) return json(404, { error: "فیشی برای این سفارش ثبت نشده است." });
    const filename = uploadFilenameFromUrl(order.receiptImageUrl);
    if (!filename || !/^receipt-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      return json(404, { error: "فایل یافت نشد." });
    }
    const upload = await getUpload(env, filename);
    if (!upload) return json(404, { error: "فایل یافت نشد." });
    return uploadResponse(upload, "private, max-age=300");
  }

  if (method === "POST" && receiptMatch) {
    const order = await findOrderByCode(env, receiptMatch[1]);
    if (!order) return json(404, { error: "سفارش پیدا نشد." });
    const body = await readJsonBody(request);
    const customer = await getCustomer(env, state, request);
    const allowed =
      tokenMatches(body.trackingToken, order.trackingToken) ||
      Boolean(customer && order.userId === customer.id);
    if (!allowed) return json(403, { error: "دسترسی مجاز نیست." });
    const receiptRefCode = normalizeDigits(body.receiptRefCode || "").trim().slice(0, 32);
    const prevReceipt = order.receiptImageUrl;
    const receiptImageUrl = body.receiptImageDataUrl
      ? await saveImageDataUrl(env, body.receiptImageDataUrl, "receipt")
      : order.receiptImageUrl;
    if (!receiptImageUrl && !receiptRefCode) {
      return json(400, { error: "لطفاً تصویر فیش جدید یا کد پیگیری را وارد کنید." });
    }
    const now = new Date().toISOString();
    if (receiptImageUrl) {
      order.receiptImageUrl = receiptImageUrl;
      if (prevReceipt && prevReceipt !== receiptImageUrl) await cleanupOrderReceipt(env, prevReceipt);
    }
    if (receiptRefCode) order.receiptRefCode = receiptRefCode;
    order.paymentStatus = "pending_verification";
    order.status = "awaiting_payment";
    order.rejectReason = null;
    order.updatedAt = now;
    order.statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    order.statusHistory.push({ status: "awaiting_payment", at: now, label: "ارسال مجدد فیش واریزی" });
    await saveOrder(env, order);
    await broadcastEvent(env, "order:updated", { order });
    return json(200, { order });
  }

  /* ---- admin auth ---- */

  /* ---- online payment gateway (infrastructure; disabled until configured) ----
     Activation later: set settings.gatewayProvider + onlinePaymentEnabled in
     admin, add the merchant secret as a Worker secret (GATEWAY_MERCHANT_ID),
     and implement the provider adapter below. See cloudflare/PAYMENT_GATEWAY.md.
     Adapter interface:
       createPayment({ amount, orderCode, callbackUrl, mobile })
         -> { redirectUrl, authority }
       verifyPayment({ authority, amount, params }) -> { ok, refId } */
  const gatewayAdapter = (env, settings) => {
    if (!settings.onlinePaymentEnabled || !settings.gatewayProvider) return null;
    if (!env.GATEWAY_MERCHANT_ID) return null;
    // TODO(gateway): return the real adapter for settings.gatewayProvider
    // (zarinpal | zibal | idpay) once a merchant account exists.
    return null;
  };

  const ensurePaymentsTable = async (env) => {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL, order_code TEXT NOT NULL,
        provider TEXT NOT NULL, authority TEXT, amount INTEGER NOT NULL,
        status TEXT NOT NULL, ref_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      )`
    ).run();
  };

  if (method === "POST" && pathname === "/api/payments/create") {
    const body = await readJsonBody(request, 64 * 1024);
    const order = await findOrderByIdOrCode(env, String(body.orderCode || ""));
    const customer = await getCustomer(env, state, request);
    const owns =
      order &&
      ((body.trackingToken && body.trackingToken === order.trackingToken) ||
        (customer && order.userId === customer.id));
    if (!order || !owns) return json(404, { error: "سفارش پیدا نشد." });
    if (order.paymentMethod !== "online_gateway" || order.paymentStatus === "paid") {
      return json(400, { error: "این سفارش نیازمند پرداخت آنلاین نیست." });
    }
    const adapter = gatewayAdapter(env, state.settings);
    if (!adapter) {
      return json(501, { error: "درگاه پرداخت آنلاین هنوز فعال نشده است.", code: "GATEWAY_NOT_CONFIGURED" });
    }
    await ensurePaymentsTable(env);
    const callbackUrl = `${url.origin}/api/payments/callback/${state.settings.gatewayProvider}`;
    const created = await adapter.createPayment({
      amount: order.total, orderCode: order.orderCode, callbackUrl, mobile: order.customerPhone,
    });
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO payments (id, order_id, order_code, provider, authority, amount, status, ref_id, created_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,'pending',NULL,?7,?7)"
    ).bind(crypto.randomUUID(), order.id, order.orderCode, state.settings.gatewayProvider,
           created.authority || null, order.total, now).run();
    return json(200, { redirectUrl: created.redirectUrl, authority: created.authority || null });
  }

  const paymentCallbackMatch = pathname.match(/^\/api\/payments\/callback\/([a-z]+)$/);
  if (paymentCallbackMatch && (method === "GET" || method === "POST")) {
    const resultUrl = (status, code) =>
      Response.redirect(`${url.origin}/payment/result?status=${status}${code ? `&code=${code}` : ""}`, 302);
    const adapter = gatewayAdapter(env, state.settings);
    if (!adapter) return resultUrl("unavailable");
    await ensurePaymentsTable(env);
    const params = Object.fromEntries(url.searchParams.entries());
    if (method === "POST") {
      const form = await request.formData().catch(() => null);
      if (form) for (const [k, v] of form.entries()) params[k] = String(v);
    }
    const authority = params.Authority || params.authority || params.trackId || "";
    const attempt = await env.DB.prepare(
      "SELECT * FROM payments WHERE authority = ?1 ORDER BY created_at DESC LIMIT 1"
    ).bind(authority).first();
    if (!attempt) return resultUrl("failed");
    const order = await findOrderByIdOrCode(env, attempt.order_id);
    if (!order) return resultUrl("failed");
    if (order.paymentStatus === "paid") return resultUrl("success", order.orderCode);
    const verified = await adapter.verifyPayment({ authority, amount: attempt.amount, params });
    const now = new Date().toISOString();
    await env.DB.prepare(
      "UPDATE payments SET status = ?1, ref_id = ?2, updated_at = ?3 WHERE id = ?4"
    ).bind(verified.ok ? "paid" : "failed", verified.refId || null, now, attempt.id).run();
    if (!verified.ok) return resultUrl("failed", order.orderCode);
    order.paymentStatus = "paid";
    order.status = "confirmed";
    order.statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    order.statusHistory.push({ status: "confirmed", at: now, label: "پرداخت آنلاین موفق — در صف آشپزخانه" });
    order.updatedAt = now;
    await saveOrder(env, order);
    await broadcastEvent(env, "order:updated", { order });
    return resultUrl("success", order.orderCode);
  }

  const paymentStatusMatch = pathname.match(/^\/api\/payments\/status\/([^/]+)$/);
  if (method === "GET" && paymentStatusMatch) {
    const order = await findOrderByIdOrCode(env, decodeURIComponent(paymentStatusMatch[1]));
    const customer = await getCustomer(env, state, request);
    const owns =
      order &&
      ((url.searchParams.get("token") && url.searchParams.get("token") === order.trackingToken) ||
        (customer && order.userId === customer.id));
    if (!order || !owns) return json(404, { error: "سفارش پیدا نشد." });
    return json(200, { orderCode: order.orderCode, paymentStatus: order.paymentStatus, status: order.status });
  }

  if (method === "POST" && pathname === "/api/admin/login") {
    const loginKey = `login:${clientIp(request)}`;
    const rate = await rateHit(env, loginKey, LOGIN_LIMIT);
    if (!rate.allowed) return tooManyRequests(rate, "تلاش‌های ورود بیش از حد مجاز است. ده دقیقه بعد دوباره تلاش کنید.");
    const body = await readJsonBody(request, 64 * 1024);
    if (!state.adminPinHash) {
      return json(503, { error: "رمز ادمین روی این سرور تنظیم نشده است. ابتدا داده‌ها را منتقل کنید یا ADMIN_PIN را تنظیم کنید." });
    }
    if (!verifyPin(body.pin || "", state.adminPinHash)) {
      return json(401, { error: "رمز عبور اشتباه است." });
    }
    await rateReset(env, loginKey);
    const token = createAdminToken(state);
    return json(
      200,
      { ok: true, mustChangePin: Boolean(state.mustChangePin) },
      { "Set-Cookie": cookieHeader(request, url, "tb_admin_token", token, 7 * 24 * 3600) }
    );
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    return json(200, { ok: true }, { "Set-Cookie": cookieHeader(request, url, "tb_admin_token", "", 0) });
  }

  if (method === "GET" && pathname === "/api/admin/me") {
    const authenticated = isAdminAuthenticated(state, request);
    return json(200, {
      authenticated,
      mustChangePin: authenticated ? Boolean(state.mustChangePin) : false,
    });
  }

  /* ---- authenticated admin ---- */
  if (pathname.startsWith("/api/admin/")) {
    if (!isAdminAuthenticated(state, request)) {
      return json(401, { error: "لطفاً ابتدا وارد پنل مدیریت شوید." });
    }
    const isPinEndpoint = pathname === "/api/admin/pin";
    if (state.mustChangePin && !isPinEndpoint) {
      return json(403, { error: "برای ادامه باید رمز عبور ادمین را تغییر دهید.", code: "PIN_CHANGE_REQUIRED" });
    }

    if (method === "POST" && isPinEndpoint) {
      const body = await readJsonBody(request, 64 * 1024);
      if (!state.mustChangePin && !verifyPin(body.currentPin || "", state.adminPinHash)) {
        return json(400, { error: "رمز فعلی درست نیست." });
      }
      const clean = normalizeDigits(String(body.newPin || "")).trim();
      if (clean.length < 4 || clean.length > 32) {
        return json(400, { error: "رمز عبور باید حداقل ۴ کاراکتر باشد." });
      }
      if (isWeakPin(clean)) {
        return json(400, { error: "این رمز بیش از حد ساده است؛ رمزی با کاراکترهای متفاوت انتخاب کنید." });
      }
      state.adminPinHash = hashPin(clean);
      state.authSecret = crypto.randomBytes(32).toString("hex");
      state.mustChangePin = false;
      legacyCheckedHash = state.adminPinHash;
      await saveKv(env, {
        adminPinHash: state.adminPinHash,
        authSecret: state.authSecret,
        mustChangePin: false,
      });
      const token = createAdminToken(state);
      return json(
        200,
        { ok: true, mustChangePin: false },
        { "Set-Cookie": cookieHeader(request, url, "tb_admin_token", token, 7 * 24 * 3600) }
      );
    }

    if (method === "GET" && pathname === "/api/admin/events") {
      return adminEventsStream(request, env);
    }

    if (method === "GET" && pathname === "/api/admin/orders") {
      let orders = await listOrders(env);
      const statusFilter = url.searchParams.get("status");
      const typeFilter = url.searchParams.get("orderType");
      const branchFilter = url.searchParams.get("branchId");
      const q = normalizeDigits(url.searchParams.get("q") || "").trim().toLowerCase();
      if (statusFilter && statusFilter !== "all") orders = orders.filter((o) => o.status === statusFilter);
      if (typeFilter && typeFilter !== "all") orders = orders.filter((o) => o.orderType === typeFilter);
      if (branchFilter && branchFilter !== "all") orders = orders.filter((o) => (o.branchId || "central") === branchFilter);
      if (q) {
        orders = orders.filter(
          (o) =>
            o.orderCode.toLowerCase().includes(q) ||
            (o.customerName || "").toLowerCase().includes(q) ||
            (o.customerPhone || "").includes(q) ||
            (o.tableNumber || "").includes(q) ||
            (o.address || "").toLowerCase().includes(q)
        );
      }
      return json(200, { orders });
    }

    if (method === "GET" && pathname === "/api/admin/stats") {
      const orders = await listOrders(env);
      const todayKey = tehranDateKey();
      // Revenue/counts only include paid-or-pay-on-delivery orders:
      // rejected receipts and orders still awaiting receipt approval are excluded.
      const nonCancelled = orders.filter(
        (o) => o.status !== "cancelled" && !["rejected", "pending_verification", "pending_payment"].includes(o.paymentStatus)
      );
      const todayOrders = orders.filter((o) => tehranDateKey(o.createdAt) === todayKey);
      const todayValid = todayOrders.filter((o) => nonCancelled.includes(o));
      const todayRevenue = todayValid.reduce((s, o) => s + (o.total || 0), 0);
      const totalRevenue = nonCancelled.reduce((s, o) => s + (o.total || 0), 0);
      const pendingReceipts = orders.filter(
        (o) => o.paymentMethod === "card_to_card" && o.paymentStatus === "pending_verification" && o.status !== "cancelled"
      ).length;
      const activeKitchen = orders.filter((o) => ["confirmed", "preparing", "ready"].includes(o.status)).length;
      const avgOrderValue = nonCancelled.length > 0 ? Math.round(totalRevenue / nonCancelled.length) : 0;
      const byType = { dine_in: 0, pickup: 0, delivery: 0 };
      const byBranch = { central: 0, express: 0 };
      const itemSales = {};
      for (const o of nonCancelled) {
        if (byType[o.orderType] != null) byType[o.orderType]++;
        const bKey = o.branchId || "central";
        if (byBranch[bKey] != null) byBranch[bKey]++;
        for (const line of o.items || []) {
          if (!itemSales[line.name]) itemSales[line.name] = { name: line.name, qty: 0, revenue: 0 };
          itemSales[line.name].qty += line.qty;
          itemSales[line.name].revenue += line.lineTotal;
        }
      }
      const topItems = Object.values(itemSales).sort((a, b) => b.qty - a.qty).slice(0, 6);
      const daily = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400_000);
        const key = tehranDateKey(d);
        const label = new Intl.DateTimeFormat("fa-IR", {
          timeZone: "Asia/Tehran", month: "numeric", day: "numeric",
        }).format(d);
        const dayOrders = nonCancelled.filter((o) => tehranDateKey(o.createdAt) === key);
        daily.push({ key, label, count: dayOrders.length, revenue: dayOrders.reduce((s, o) => s + (o.total || 0), 0) });
      }
      return json(200, {
        todayOrders: todayValid.length, todayRevenue,
        totalOrders: nonCancelled.length, totalRevenue, avgOrderValue,
        pendingReceipts, activeKitchen, byType, byBranch, topItems, daily,
      });
    }

    const adminOrderMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (method === "PATCH" && adminOrderMatch) {
      const order = await findOrderByIdOrCode(env, decodeURIComponent(adminOrderMatch[1]));
      if (!order) return json(404, { error: "سفارش یافت نشد." });
      const body = await readJsonBody(request);
      const now = new Date().toISOString();
      order.statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
      if (body.action === "approve_receipt") {
        order.paymentStatus = "verified";
        order.rejectReason = null;
        order.status = body.nextStatus || "preparing";
        order.statusHistory.push({ status: order.status, at: now, label: "تایید فیش واریزی و شروع آماده‌سازی" });
      } else if (body.action === "reject_receipt") {
        order.paymentStatus = "rejected";
        order.status = "awaiting_payment";
        order.rejectReason = String(body.reason || "فیش واریزی تایید نشد. لطفاً مجدداً بررسی کنید.").slice(0, 200);
        order.statusHistory.push({ status: "awaiting_payment", at: now, label: `رد فیش: ${order.rejectReason}` });
      } else {
        if (body.status && ORDER_STATUS_LABELS[body.status]) {
          order.status = body.status;
          order.statusHistory.push({ status: body.status, at: now, label: ORDER_STATUS_LABELS[body.status] });
          if (body.status === "cancelled" && body.reason) {
            order.rejectReason = String(body.reason).slice(0, 200);
          }
        }
        if (body.paymentStatus) order.paymentStatus = body.paymentStatus;
        if (typeof body.estimatedPrepMinutes === "number") order.estimatedPrepMinutes = body.estimatedPrepMinutes;
      }
      order.updatedAt = now;
      await saveOrder(env, order);
      await broadcastEvent(env, "order:updated", { order });
      return json(200, { order });
    }

    if (method === "DELETE" && adminOrderMatch) {
      const order = await findOrderByIdOrCode(env, decodeURIComponent(adminOrderMatch[1]));
      if (!order) return json(404, { error: "سفارش یافت نشد." });
      await env.DB.prepare("DELETE FROM orders WHERE id = ?1").bind(order.id).run();
      await cleanupOrderReceipt(env, order.receiptImageUrl);
      await broadcastEvent(env, "order:deleted", { id: order.id });
      return json(200, { ok: true });
    }

    if (method === "POST" && pathname === "/api/admin/menu/items") {
      const body = await readJsonBody(request);
      const category = VALID_CATEGORIES.includes(body.category) ? body.category : "burgers";
      const name = String(body.name || "").trim().slice(0, 80);
      if (name.length < 2) return json(400, { error: "لطفاً نام محصول را (حداقل ۲ کاراکتر) وارد کنید." });
      const price = Number(normalizeDigits(String(body.price || "")).replace(/[^\d]/g, ""));
      if (!price || price <= 0) return json(400, { error: "لطفاً قیمت معتبر (بیشتر از صفر) وارد کنید." });
      let doublePrice = null;
      if (body.doublePrice !== undefined && body.doublePrice !== null && String(body.doublePrice).trim() !== "") {
        const dp = Number(normalizeDigits(String(body.doublePrice)).replace(/[^\d]/g, ""));
        if (dp > 0) doublePrice = dp;
      }
      let image = null;
      if (body.imageDataUrl) {
        image = await saveImageDataUrl(env, body.imageDataUrl, "item");
      } else if (body.image !== undefined) {
        const cleanImg = sanitizeFoodImageUrl(body.image);
        if (cleanImg !== undefined) image = cleanImg;
      }
      const item = {
        id: `item-${crypto.randomBytes(4).toString("hex")}`,
        category,
        name,
        price,
        doublePrice,
        badge: sanitizeBadge(body.badge) ?? null,
        image,
        icon: typeof body.icon === "string" && body.icon.trim() ? body.icon.trim().slice(0, 16) : null,
        art: sanitizeArt(body.art, categoryDefaultKind(category)),
        moods: sanitizeMoods(body.moods) || ["classic"],
        ingredients: sanitizeIngredients(body.ingredients) || [],
        note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 120) : null,
        available: body.available !== false,
        isCustom: true,
        createdAt: new Date().toISOString(),
      };
      state.customItems = [...(state.customItems || []), item];
      await saveKv(env, { customItems: state.customItems });
      await broadcastEvent(env, "menu:updated", { menuOverrides: state.menuOverrides, customItems: state.customItems });
      return json(201, { item, menuOverrides: state.menuOverrides, customItems: state.customItems });
    }

    const deleteMenuItemMatch = pathname.match(/^\/api\/admin\/menu\/items\/([^/]+)$/);
    if (method === "DELETE" && deleteMenuItemMatch) {
      const itemId = decodeURIComponent(deleteMenuItemMatch[1]);
      if (isBaseMenuItem(itemId)) {
        return json(400, { error: "آیتم‌های پایه منو را نمی‌توان حذف کرد؛ می‌توانید وضعیت آن را ناموجود کنید." });
      }
      const idx = (state.customItems || []).findIndex((i) => i.id === itemId);
      if (idx === -1) return json(404, { error: "محصول یافت نشد." });
      const [removed] = state.customItems.splice(idx, 1);
      if (state.menuOverrides?.[itemId]) delete state.menuOverrides[itemId];
      await saveKv(env, { customItems: state.customItems, menuOverrides: state.menuOverrides });
      await cleanupUnusedFoodUpload(env, state, removed?.image);
      await broadcastEvent(env, "menu:updated", { menuOverrides: state.menuOverrides, customItems: state.customItems });
      return json(200, { ok: true, menuOverrides: state.menuOverrides, customItems: state.customItems });
    }

    if (method === "PUT" && pathname === "/api/admin/menu") {
      const body = await readJsonBody(request);
      state.customItems = state.customItems || [];
      state.menuOverrides = state.menuOverrides || {};
      if (body.reset) {
        const oldUploads = Object.values(state.menuOverrides).map((ov) => ov?.image).filter(Boolean);
        state.menuOverrides = {};
        await saveKv(env, { menuOverrides: state.menuOverrides });
        for (const u of oldUploads) await cleanupUnusedFoodUpload(env, state, u);
      } else if (body.itemId) {
        const customIdx = state.customItems.findIndex((i) => i.id === body.itemId);
        const isBase = isBaseMenuItem(body.itemId);
        if (customIdx === -1 && !isBase) return json(404, { error: "محصول مورد نظر یافت نشد." });
        const target = customIdx >= 0 ? { ...state.customItems[customIdx] } : { ...(state.menuOverrides[body.itemId] || {}) };
        const previousImage = target.image;
        if (typeof body.available === "boolean") target.available = body.available;
        if (typeof body.name === "string" && body.name.trim().length >= 2) target.name = body.name.trim().slice(0, 80);
        if (customIdx >= 0 && VALID_CATEGORIES.includes(body.category)) target.category = body.category;
        if (body.price !== undefined) {
          const p = Number(normalizeDigits(String(body.price)).replace(/[^\d]/g, ""));
          if (p > 0) target.price = p;
        }
        if (body.doublePrice !== undefined) {
          if (body.doublePrice === null || String(body.doublePrice).trim() === "") {
            target.doublePrice = null;
          } else {
            const dp = Number(normalizeDigits(String(body.doublePrice)).replace(/[^\d]/g, ""));
            if (dp > 0) target.doublePrice = dp;
          }
        }
        if (body.imageDataUrl) {
          target.image = await saveImageDataUrl(env, body.imageDataUrl, "item");
        } else if (body.image !== undefined) {
          const cleanImg = sanitizeFoodImageUrl(body.image);
          if (cleanImg !== undefined) target.image = cleanImg;
        }
        if (body.icon !== undefined) {
          target.icon = typeof body.icon === "string" && body.icon.trim() ? body.icon.trim().slice(0, 16) : null;
        }
        if (body.art !== undefined) target.art = sanitizeArt(body.art, categoryDefaultKind(target.category || "burgers"));
        if (body.ingredients !== undefined) {
          const cleanIng = sanitizeIngredients(body.ingredients);
          if (cleanIng) target.ingredients = cleanIng;
        }
        if (body.note !== undefined) {
          target.note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 120) : null;
        }
        if (body.badge !== undefined) {
          const cleanBadge = sanitizeBadge(body.badge);
          if (cleanBadge !== undefined) target.badge = cleanBadge;
        }
        if (body.moods !== undefined) {
          const cleanMoods = sanitizeMoods(body.moods);
          if (cleanMoods) target.moods = cleanMoods;
        }
        if (customIdx >= 0) state.customItems[customIdx] = target;
        else state.menuOverrides[body.itemId] = target;
        await saveKv(env, { customItems: state.customItems, menuOverrides: state.menuOverrides });
        if (previousImage && previousImage !== target.image) {
          await cleanupUnusedFoodUpload(env, state, previousImage);
        }
      } else if (body.menuOverrides && typeof body.menuOverrides === "object") {
        state.menuOverrides = body.menuOverrides;
        await saveKv(env, { menuOverrides: state.menuOverrides });
      }
      await broadcastEvent(env, "menu:updated", { menuOverrides: state.menuOverrides, customItems: state.customItems });
      return json(200, { menuOverrides: state.menuOverrides, customItems: state.customItems });
    }

    if (method === "PUT" && pathname === "/api/admin/addons") {
      const body = await readJsonBody(request);
      if (!Array.isArray(body.addons)) return json(400, { error: "لیست افزودنی‌ها نامعتبر است." });
      const cleaned = [];
      for (const a of body.addons.slice(0, 30)) {
        const name = String(a?.name || "").trim().slice(0, 60);
        const price = Number(normalizeDigits(String(a?.price ?? 0)).replace(/[^\d]/g, "")) || 0;
        if (!name || price < 0) continue;
        const id =
          typeof a.id === "string" && /^addon-[a-z0-9-]+$/i.test(a.id)
            ? a.id
            : `addon-${crypto.randomBytes(4).toString("hex")}`;
        cleaned.push({
          id, name, price,
          category: a.category === "sauces" ? "sauces" : "toppings",
          available: a.available !== false,
        });
      }
      state.addons = cleaned;
      await saveKv(env, { addons: state.addons });
      await broadcastEvent(env, "menu:updated", { addons: state.addons });
      return json(200, { addons: state.addons });
    }

    if (method === "PUT" && pathname === "/api/admin/settings") {
      const body = await readJsonBody(request);
      const s = state.settings;
      if (["auto", "open", "closed"].includes(body.storeOpenOverride)) s.storeOpenOverride = body.storeOpenOverride;
      if (typeof body.acceptingOrders === "boolean") s.acceptingOrders = body.acceptingOrders;
      if (typeof body.allowPayAtLocation === "boolean") s.allowPayAtLocation = body.allowPayAtLocation;
      if (typeof body.onlinePaymentEnabled === "boolean") s.onlinePaymentEnabled = body.onlinePaymentEnabled;
      if (typeof body.gatewayProvider === "string") {
        const provider = body.gatewayProvider.trim().toLowerCase();
        if (["", "zarinpal", "zibal", "idpay"].includes(provider)) s.gatewayProvider = provider;
      }
      if (body.deliveryFee !== undefined) {
        const fee = Number(normalizeDigits(String(body.deliveryFee)).replace(/[^\d]/g, ""));
        if (!Number.isNaN(fee) && fee >= 0) s.deliveryFee = fee;
      }
      if (body.freeDeliveryThreshold !== undefined) {
        const th = Number(normalizeDigits(String(body.freeDeliveryThreshold)).replace(/[^\d]/g, ""));
        if (!Number.isNaN(th) && th >= 0) s.freeDeliveryThreshold = th;
      }
      if (body.estimatedPrepMinutes !== undefined) {
        s.estimatedPrepMinutes = Math.max(5, Math.min(180, Number(normalizeDigits(String(body.estimatedPrepMinutes))) || 25));
      }
      if (body.hours && typeof body.hours === "object") {
        const open = Number(normalizeDigits(String(body.hours.open ?? s.hours?.open ?? 12)));
        const close = Number(normalizeDigits(String(body.hours.close ?? s.hours?.close ?? 24)));
        if (Number.isFinite(open) && open >= 0 && open <= 24 && Number.isFinite(close) && close >= 0 && close <= 24) {
          s.hours = { open, close };
        }
      }
      if (typeof body.cardNumber === "string") s.cardNumber = normalizeDigits(body.cardNumber).trim().slice(0, 32);
      if (typeof body.cardOwner === "string") s.cardOwner = body.cardOwner.trim().slice(0, 60);
      if (typeof body.bankName === "string") s.bankName = body.bankName.trim().slice(0, 40);
      await saveKv(env, { settings: s });
      await broadcastEvent(env, "settings:updated", { settings: publicSettings(s) });
      return json(200, { settings: publicSettings(s) });
    }
  }

  return json(404, { error: "مسیر API یافت نشد." });
}

/* ---- admin SSE via events-table polling ---- */

function adminEventsStream(request, env) {
  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (text) => {
        if (cancelled) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cancelled = true;
        }
      };
      send(`event: hello\ndata: ${JSON.stringify({ ok: true, time: Date.now() })}\n\n`);
      let lastId = 0;
      try {
        const row = await env.DB.prepare("SELECT COALESCE(MAX(id), 0) AS max_id FROM events").first();
        lastId = row?.max_id || 0;
      } catch {
        /* events table may not exist on a partially-migrated DB */
      }
      const startedAt = Date.now();
      let lastKeepalive = Date.now();
      // Cap a single SSE connection at ~55s; EventSource auto-reconnects.
      while (!cancelled && Date.now() - startedAt < 55_000) {
        if (request.signal?.aborted) break;
        await new Promise((r) => setTimeout(r, 2000));
        if (cancelled || request.signal?.aborted) break;
        try {
          const { results } = await env.DB.prepare(
            "SELECT id, type, data FROM events WHERE id > ?1 ORDER BY id ASC LIMIT 50"
          )
            .bind(lastId)
            .all();
          for (const ev of results || []) {
            lastId = ev.id;
            send(`event: ${ev.type}\ndata: ${ev.data}\n\n`);
          }
        } catch {
          /* keep polling */
        }
        if (Date.now() - lastKeepalive > 25_000) {
          lastKeepalive = Date.now();
          send(": keepalive\n\n");
        }
      }
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      ...SECURITY_HEADERS,
    },
  });
}

/* ---------------- entry ---------------- */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(method) && !isSameOriginRequest(request, url)) {
        return json(403, { error: "درخواست از منبع نامعتبر رد شد." });
      }

      if (url.pathname.startsWith("/uploads/")) {
        if (method !== "GET") return json(404, { error: "فایل یافت نشد." });
        const state = await loadState(env);
        return await handleUploads(request, env, state, url);
      }

      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url);
      }

      // Static assets + SPA fallback.
      if (env.ASSETS) {
        const assetResponse = await env.ASSETS.fetch(request);
        if (assetResponse.status !== 404) return assetResponse;
        const isAdminPath =
          url.pathname === "/admin" || url.pathname === "/admin/" || url.pathname.startsWith("/admin/");
        const fallbackPath = isAdminPath ? "/admin.html" : "/index.html";
        const fallbackUrl = new URL(fallbackPath, url);
        return await env.ASSETS.fetch(new Request(fallbackUrl, request));
      }
      return json(404, { error: "یافت نشد." });
    } catch (err) {
      const status = err?.status || 500;
      return json(status, { error: err?.message || "خطای داخلی سرور" });
    }
  },
};
