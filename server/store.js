import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { MENU, BRAND, DEFAULT_ADDONS, BRANCHES } from "../src/data/menuData.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

const ALL_BASE_ITEMS = Object.values(MENU).flatMap((c) => c.items);

/* Business hours are always evaluated in Tehran, not on the server's clock. */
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

export function isStoreOpen(settings, date = new Date()) {
  if (settings?.storeOpenOverride === "open") return true;
  if (settings?.storeOpenOverride === "closed") return false;
  const hours = settings?.hours || BRAND.hours;
  const open = Number(hours?.open ?? 0);
  const close = Number(hours?.close ?? 24);
  if (!Number.isFinite(open) || !Number.isFinite(close) || open === close) return true;
  const now = tehranHourFloat(date);
  return close > open ? now >= open && now < close : now >= open || now < close;
}

export function normalizeDigits(str = "") {
  return String(str)
    .replace(/[۰-۹]/g, (d) => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)])
    .replace(/[٠-٩]/g, (d) => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
}

function hashPin(pin, salt = crypto.randomBytes(16).toString("hex")) {
  const clean = normalizeDigits(String(pin ?? "")).trim();
  const hash = crypto.scryptSync(clean, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPin(pin, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const derived = crypto.scryptSync(normalizeDigits(String(pin)).trim(), salt, 32);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const WEAK_PINS = new Set([
  "1234",
  "12345",
  "123456",
  "0000",
  "1111",
  "2222",
  "3333",
  "4444",
  "5555",
  "6666",
  "7777",
  "8888",
  "9999",
  "4321",
  "admin",
  "password",
]);

function isWeakPin(pin) {
  return WEAK_PINS.has(pin) || /^(\w)\1*$/.test(pin);
}

function generatePin() {
  return String(crypto.randomInt(100000, 1000000));
}

function writeInitialPinFile(pin) {
  try {
    ensureDirs();
    const file = path.join(DATA_DIR, "INITIAL_ADMIN_PIN.txt");
    fs.writeFileSync(
      file,
      `رمز موقت پنل مدیریت طهرونی برگر: ${pin}\n\n` +
        "پس از اولین ورود، سایت از شما می‌خواهد رمز جدید تعیین کنید.\n" +
        "این فایل را بعد از تعیین رمز جدید پاک کنید.\n",
      "utf8"
    );
  } catch {
    /* the pin is also printed to the console */
  }
}

function ensureAdminCredentials(db) {
  const hasLegacyDefault = db.adminPinHash ? verifyPin("1234", db.adminPinHash) : false;
  if (db.adminPinHash && !hasLegacyDefault) {
    return false;
  }

  const envPin = normalizeDigits(String(process.env.ADMIN_PIN || "")).trim();
  if (envPin) {
    db.adminPinHash = hashPin(envPin);
    db.mustChangePin = false;
    return true;
  }

  const pin = generatePin();
  db.adminPinHash = hashPin(pin);
  db.mustChangePin = true;
  writeInitialPinFile(pin);
  console.log(
    `\n[i] رمز اولیه پنل مدیریت: ${pin}\n` +
      `    در data/INITIAL_ADMIN_PIN.txt ذخیره شد؛ پس از اولین ورود باید تغییرش دهید.\n`
  );
  return true;
}

function defaultDb() {
  return {
    nextOrderSeq: 1001,
    authSecret: crypto.randomBytes(32).toString("hex"),
    customerAuthSecret: crypto.randomBytes(32).toString("hex"),
    adminPinHash: null,
    mustChangePin: true,
    settings: {
      storeOpenOverride: "auto", // "auto" | "open" | "closed"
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
    users: [],
    orders: [],
  };
}

let dbCache = null;
let writeQueue = Promise.resolve();

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function getDb() {
  if (dbCache) return dbCache;
  ensureDirs();
  let needsWrite = false;

  if (!fs.existsSync(DB_FILE)) {
    dbCache = defaultDb();
    needsWrite = true;
  } else {
    try {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      const parsed = JSON.parse(raw);
      const def = defaultDb();
      dbCache = {
        ...def,
        ...parsed,
        settings: {
          ...def.settings,
          ...(parsed.settings || {}),
          hours: { ...def.settings.hours, ...(parsed.settings?.hours || {}) },
        },
        menuOverrides: parsed.menuOverrides || {},
        customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
        addons:
          Array.isArray(parsed.addons) && parsed.addons.length > 0
            ? parsed.addons
            : def.addons,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      };
      if (!parsed.customerAuthSecret || !Array.isArray(parsed.users)) needsWrite = true;
    } catch {
      dbCache = defaultDb();
      needsWrite = true;
    }
  }

  if (ensureAdminCredentials(dbCache)) needsWrite = true;

  if (needsWrite) {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(dbCache, null, 2), "utf8");
    } catch {
      /* the next saveDb() retries */
    }
  }
  return dbCache;
}

export function saveDb() {
  ensureDirs();
  const snapshot = JSON.stringify(getDb(), null, 2);
  writeQueue = writeQueue.then(async () => {
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, snapshot, "utf8");
    await fs.promises.rename(tmp, DB_FILE);
  });
  return writeQueue;
}

export function createAdminToken() {
  const db = getDb();
  const payload = Buffer.from(
    JSON.stringify({
      role: "admin",
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", db.authSecret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const db = getDb();
  const expected = crypto
    .createHmac("sha256", db.authSecret)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.role === "admin" && typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export function setAdminPin(newPin) {
  const clean = normalizeDigits(String(newPin || "")).trim();
  if (clean.length < 4 || clean.length > 32) {
    throw Object.assign(new Error("رمز عبور باید حداقل ۴ کاراکتر باشد."), { status: 400 });
  }
  if (isWeakPin(clean)) {
    throw Object.assign(
      new Error("این رمز بیش از حد ساده است؛ رمزی با کاراکترهای متفاوت انتخاب کنید."),
      { status: 400 }
    );
  }
  const db = getDb();
  db.adminPinHash = hashPin(clean);
  db.authSecret = crypto.randomBytes(32).toString("hex");
  db.mustChangePin = false;
  return saveDb();
}

/* ---------------- Customer accounts (optional, phone + password) ---------------- */

export function normalizePhone(phone) {
  let clean = normalizeDigits(String(phone || "")).replace(/[^\d+]/g, "");
  if (clean.startsWith("+98")) clean = `0${clean.slice(3)}`;
  else if (clean.startsWith("0098")) clean = `0${clean.slice(4)}`;
  else if (/^98\d{10}$/.test(clean)) clean = `0${clean.slice(2)}`;
  return clean.replace(/\D/g, "");
}

export function isValidMobilePhone(phone) {
  return /^09\d{9}$/.test(normalizePhone(phone));
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const clean = normalizeDigits(String(password ?? ""));
  const hash = crypto.scryptSync(clean, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const clean = normalizeDigits(String(password ?? ""));
  const derived = crypto.scryptSync(clean, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function validateCustomerPassword(password) {
  const clean = normalizeDigits(String(password ?? ""));
  if (clean.length < 6 || clean.length > 64) {
    throw Object.assign(new Error("رمز عبور باید حداقل ۶ کاراکتر باشد."), { status: 400 });
  }
  if (/^(.)\1+$/.test(clean) || ["123456", "654321", "password", "qwerty"].includes(clean.toLowerCase())) {
    throw Object.assign(new Error("این رمز بیش از حد ساده است؛ رمز دیگری انتخاب کنید."), {
      status: 400,
    });
  }
  return clean;
}

export function sanitizeCustomer(user) {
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

export function findCustomerByPhone(phone) {
  const db = getDb();
  const clean = normalizePhone(phone);
  return (db.users || []).find((u) => u.phone === clean) || null;
}

export function findCustomerById(id) {
  const db = getDb();
  return (db.users || []).find((u) => u.id === id) || null;
}

export function createCustomer({ name, phone, password, address = "" }) {
  const db = getDb();
  if (!Array.isArray(db.users)) db.users = [];
  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(),
    name: String(name || "").trim().slice(0, 60),
    phone: normalizePhone(phone),
    passwordHash: hashPassword(password),
    address: String(address || "").trim().slice(0, 260),
    tokenVersion: 1,
    createdAt: now,
    updatedAt: now,
  };
  db.users.push(user);
  return user;
}

export function createCustomerToken(user) {
  const db = getDb();
  const payload = Buffer.from(
    JSON.stringify({
      role: "customer",
      sub: user.id,
      tokenVersion: user.tokenVersion || 1,
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", db.customerAuthSecret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyCustomerToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const db = getDb();
  if (!db.customerAuthSecret) return null;
  const expected = crypto
    .createHmac("sha256", db.customerAuthSecret)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (data.role !== "customer" || typeof data.exp !== "number" || data.exp <= Date.now()) {
      return null;
    }
    const user = findCustomerById(data.sub);
    if (!user || (user.tokenVersion || 1) !== data.tokenVersion) return null;
    return user;
  } catch {
    return null;
  }
}

export function setCustomerPassword(user, newPassword) {
  user.passwordHash = hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 1) + 1;
  user.updatedAt = new Date().toISOString();
}

const ORDER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createOrderCode(db) {
  for (let attempt = 0; attempt < 60; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += ORDER_CODE_ALPHABET[crypto.randomInt(ORDER_CODE_ALPHABET.length)];
    }
    const candidate = `TB-${code}`;
    if (!db.orders.some((o) => o.orderCode === candidate)) return candidate;
  }
  return `TB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

export function resolveBranch(branchId) {
  return BRANCHES.find((b) => b.id === branchId) || BRANCHES[0];
}

export function isBaseMenuItem(id) {
  return ALL_BASE_ITEMS.some((i) => i.id === id);
}

export function resolveAddon(addonId) {
  const db = getDb();
  const list = Array.isArray(db.addons) ? db.addons : DEFAULT_ADDONS;
  const found = list.find((a) => a.id === addonId);
  if (!found || found.available === false) return null;
  return {
    id: found.id,
    name: found.name,
    price: Number(found.price) || 0,
  };
}

export function resolveMenuItem(rawId) {
  const db = getDb();
  const overrides = db.menuOverrides || {};
  const customItems = db.customItems || [];
  const isDouble = typeof rawId === "string" && rawId.endsWith("-double");
  const baseId = isDouble ? rawId.slice(0, -"-double".length) : rawId;
  const base =
    ALL_BASE_ITEMS.find((i) => i.id === baseId) ||
    customItems.find((i) => i.id === baseId);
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
    return {
      id: rawId,
      baseId,
      name: `${itemName} (دبل)`,
      price: dblPrice,
      isDouble: true,
      available,
    };
  }
  return {
    id: baseId,
    baseId,
    name: itemName,
    price: basePrice,
    isDouble: false,
    available,
  };
}

function saveImageDataUrl(dataUrl, prefix = "receipt") {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw Object.assign(new Error("فرمت تصویر معتبر نیست (فقط JPG، PNG یا WEBP مجاز است)."), { status: 400 });
  }
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buf = Buffer.from(match[2], "base64");
  if (buf.length > 5 * 1024 * 1024) {
    throw Object.assign(new Error("حجم تصویر نباید بیشتر از ۵ مگابایت باشد."), { status: 400 });
  }
  ensureDirs();
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  return `/uploads/${filename}`;
}

export function saveReceiptDataUrl(dataUrl) {
  return saveImageDataUrl(dataUrl, "receipt");
}

export function saveFoodImageDataUrl(dataUrl) {
  return saveImageDataUrl(dataUrl, "item");
}

export function cleanupOrderReceipt(receiptUrl) {
  if (!receiptUrl || typeof receiptUrl !== "string" || !receiptUrl.startsWith("/uploads/receipt-")) return;
  const filename = path.basename(receiptUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    /* ignore cleanup failure */
  }
}

export function cleanupUnusedFoodUpload(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string" || !imageUrl.startsWith("/uploads/item-")) return;
  const db = getDb();
  const stillUsedInCustom = (db.customItems || []).some((i) => i.image === imageUrl);
  const stillUsedInOverrides = Object.values(db.menuOverrides || {}).some((ov) => ov?.image === imageUrl);
  if (stillUsedInCustom || stillUsedInOverrides) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    /* ignore cleanup failure */
  }
}

export const ORDER_STATUS_LABELS = {
  awaiting_payment: "در انتظار تایید فیش",
  confirmed: "تایید شد — در صف آشپزخانه",
  preparing: "در حال پخت روی گریل",
  ready: "آماده تحویل / ارسال",
  completed: "تحویل داده شد",
  cancelled: "لغو شده",
};

export function sanitizeOrderForCustomer(order, fullAccess = false) {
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

// SSE subscribers for real-time admin updates
const sseClients = new Set();

export function registerSseClient(res) {
  sseClients.add(res);
  res.on("close", () => sseClients.delete(res));
}

export function broadcastAdminEvent(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}
