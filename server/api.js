import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  getDb,
  saveDb,
  verifyPin,
  createAdminToken,
  verifyAdminToken,
  setAdminPin,
  normalizePhone,
  isValidMobilePhone,
  validateCustomerPassword,
  verifyPassword,
  sanitizeCustomer,
  findCustomerByPhone,
  createCustomer,
  createCustomerToken,
  verifyCustomerToken,
  setCustomerPassword,
  createOrderCode,
  resolveBranch,
  resolveAddon,
  isBaseMenuItem,
  resolveMenuItem,
  saveReceiptDataUrl,
  saveFoodImageDataUrl,
  cleanupOrderReceipt,
  cleanupUnusedFoodUpload,
  sanitizeOrderForCustomer,
  normalizeDigits,
  ORDER_STATUS_LABELS,
  UPLOADS_DIR,
  isStoreOpen,
  registerSseClient,
  broadcastAdminEvent,
} from "./store.js";
import { clientIp, hit, reset as resetRateLimit } from "./rateLimit.js";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "SAMEORIGIN",
};

const VALID_CATEGORIES = ["burgers", "salads", "drinks"];

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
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

function getAuthToken(req) {
  const cookies = parseCookies(req);
  return cookies.tb_admin_token || cookies.bg_admin_token || null;
}

function isAdminAuthenticated(req) {
  return verifyAdminToken(getAuthToken(req));
}

function isSecureRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim();
  if (proto) return proto === "https";
  return Boolean(req.socket?.encrypted);
}

function adminCookieHeader(req, token, maxAgeSeconds) {
  const parts = [
    `tb_admin_token=${encodeURIComponent(token || "")}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

function customerCookieHeader(req, token, maxAgeSeconds) {
  const parts = [
    `tb_customer_token=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

function getCustomer(req) {
  const cookies = parseCookies(req);
  return verifyCustomerToken(cookies.tb_customer_token || null);
}

function attachTrackedOrdersToCustomer(user, trackedOrders) {
  if (!user || !Array.isArray(trackedOrders)) return 0;
  const db = getDb();
  let attached = 0;
  for (const entry of trackedOrders.slice(0, 12)) {
    const code = String(entry?.orderCode || "").trim().toUpperCase();
    const token = String(entry?.trackingToken || "");
    if (!code || !token) continue;
    const order = db.orders.find((o) => o.orderCode === code);
    if (!order || !tokenMatches(token, order.trackingToken)) continue;
    if (!order.userId) {
      order.userId = user.id;
      attached += 1;
    }
  }
  return attached;
}

function isSameOriginRequest(req) {
  const site = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim();
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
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

const LOGIN_LIMIT = { windowMs: 10 * 60_000, max: 8 };
const CUSTOMER_LOGIN_LIMIT = { windowMs: 10 * 60_000, max: 8 };
const CUSTOMER_REGISTER_LIMIT = { windowMs: 10 * 60_000, max: 5 };
const ORDER_LIMIT = { windowMs: 10 * 60_000, max: 20 };
const LOOKUP_LIMIT = { windowMs: 5 * 60_000, max: 25 };

function tooManyRequests(res, limit, message) {
  sendJson(res, 429, { error: message }, { "Retry-After": String(limit.retryAfterSec) });
  return true;
}

function streamUploadFile(res, filename, cacheControl) {
  const filePath = path.join(UPLOADS_DIR, path.basename(filename));
  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { error: "فایل یافت نشد." });
    return true;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  res.writeHead(200, {
    "Content-Type": mime,
    "Cache-Control": cacheControl,
    ...SECURITY_HEADERS,
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error("حجم درخواست بیش از حد مجاز است."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error("ساختار JSON نامعتبر است."), { status: 400 }));
      }
    });
    req.on("error", (err) => reject(err));
  });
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
  if (typeof art.sauce === "string" && /^#[0-9a-fA-F]{3,8}$/.test(art.sauce)) {
    out.sauce = art.sauce;
  }
  if (art.patty === "chicken") out.patty = "chicken";
  if (typeof art.flavor === "string" && ["vanilla", "choco", "strawberry"].includes(art.flavor)) {
    out.flavor = art.flavor;
  }
  if (typeof art.variant === "string" && ["cola", "sprite", "doogh", "water"].includes(art.variant)) {
    out.variant = art.variant;
  }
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
  return ingredients
    .map((s) => String(s || "").trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 12);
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

function isValidIranPhone(phone) {
  return /^09\d{9}$/.test(phone) || /^0\d{9,10}$/.test(phone);
}

function findOrderByCode(codeParam) {
  const db = getDb();
  let raw = String(codeParam || "");
  try {
    raw = decodeURIComponent(raw);
  } catch {
    /* keep raw */
  }
  const norm = normalizeDigits(raw)
    .replace(/^#+/, "")
    .trim()
    .toUpperCase();
  const target = norm.startsWith("TB-") ? norm : `TB-${norm}`;
  return db.orders.find((o) => o.orderCode === target || o.id === codeParam);
}

export async function handleApiRequest(req, res) {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = urlObj.pathname;
  const method = (req.method || "GET").toUpperCase();

  if (!["GET", "HEAD", "OPTIONS"].includes(method) && !isSameOriginRequest(req)) {
    sendJson(res, 403, { error: "درخواست از منبع نامعتبر رد شد." });
    return true;
  }

  if (method === "GET" && pathname.startsWith("/uploads/")) {
    const filename = path.basename(pathname);
    if (!/^(receipt|item)-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      sendJson(res, 404, { error: "فایل یافت نشد." });
      return true;
    }
    if (filename.startsWith("receipt-") && !isAdminAuthenticated(req)) {
      sendJson(res, 403, { error: "دسترسی به تصویر فیش مجاز نیست." });
      return true;
    }
    return streamUploadFile(res, filename, "public, max-age=604800");
  }

  if (!pathname.startsWith("/api/")) return false;

  try {
    if (method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, time: new Date().toISOString() }), true;
    }

    if (method === "GET" && pathname === "/api/bootstrap") {
      const db = getDb();
      return (
        sendJson(res, 200, {
          settings: publicSettings(db.settings),
          menuOverrides: db.menuOverrides || {},
          customItems: db.customItems || [],
          addons: db.addons || [],
        }),
        true
      );
    }

    // Customer accounts (optional; guest ordering remains available)
    if (method === "POST" && pathname === "/api/auth/register") {
      const body = await readJsonBody(req, 64 * 1024);
      const phone = normalizePhone(body.phone || "");
      const rate = hit(`customer-register:${clientIp(req)}:${phone}`, CUSTOMER_REGISTER_LIMIT);
      if (!rate.allowed) {
        return tooManyRequests(
          res,
          rate,
          "تلاش‌های ثبت‌نام بیش از حد مجاز است. ده دقیقه بعد دوباره تلاش کنید."
        );
      }
      const name = String(body.name || "").trim().slice(0, 60);
      if (name.length < 2) {
        return sendJson(res, 400, { error: "لطفاً نام خود را وارد کنید." }), true;
      }
      if (!isValidMobilePhone(phone)) {
        return (
          sendJson(res, 400, { error: "لطفاً شماره موبایل ۱۱ رقمی معتبر وارد کنید." }), true
        );
      }
      const password = validateCustomerPassword(body.password || "");
      if (findCustomerByPhone(phone)) {
        return (
          sendJson(res, 409, {
            error: "با این شماره موبایل قبلاً حساب ساخته شده است؛ وارد حساب شوید.",
            code: "PHONE_ALREADY_REGISTERED",
          }),
          true
        );
      }
      const user = createCustomer({
        name,
        phone,
        password,
        address: body.address || "",
      });
      const attachedOrders = attachTrackedOrdersToCustomer(user, body.trackedOrders);
      await saveDb();
      const token = createCustomerToken(user);
      return (
        sendJson(
          res,
          201,
          { ok: true, customer: sanitizeCustomer(user), attachedOrders },
          { "Set-Cookie": customerCookieHeader(req, token, 30 * 24 * 3600) }
        ),
        true
      );
    }

    if (method === "POST" && pathname === "/api/auth/login") {
      const body = await readJsonBody(req, 64 * 1024);
      const phone = normalizePhone(body.phone || "");
      const loginKey = `customer-login:${clientIp(req)}:${phone}`;
      const rate = hit(loginKey, CUSTOMER_LOGIN_LIMIT);
      if (!rate.allowed) {
        return tooManyRequests(
          res,
          rate,
          "تلاش‌های ورود بیش از حد مجاز است. ده دقیقه بعد دوباره تلاش کنید."
        );
      }
      const user = findCustomerByPhone(phone);
      if (!user || !verifyPassword(body.password || "", user.passwordHash)) {
        return sendJson(res, 401, { error: "شماره موبایل یا رمز عبور اشتباه است." }), true;
      }
      resetRateLimit(loginKey);
      const attachedOrders = attachTrackedOrdersToCustomer(user, body.trackedOrders);
      if (attachedOrders > 0) await saveDb();
      const token = createCustomerToken(user);
      return (
        sendJson(
          res,
          200,
          { ok: true, customer: sanitizeCustomer(user), attachedOrders },
          { "Set-Cookie": customerCookieHeader(req, token, 30 * 24 * 3600) }
        ),
        true
      );
    }

    if (method === "POST" && pathname === "/api/auth/logout") {
      return (
        sendJson(res, 200, { ok: true }, { "Set-Cookie": customerCookieHeader(req, "", 0) }),
        true
      );
    }

    if (method === "GET" && pathname === "/api/auth/me") {
      const user = getCustomer(req);
      return (
        sendJson(res, 200, {
          authenticated: Boolean(user),
          customer: sanitizeCustomer(user),
        }),
        true
      );
    }

    if (method === "PATCH" && pathname === "/api/auth/profile") {
      const user = getCustomer(req);
      if (!user) return sendJson(res, 401, { error: "لطفاً وارد حساب شوید." }), true;
      const body = await readJsonBody(req, 64 * 1024);
      const name = String(body.name ?? user.name ?? "").trim().slice(0, 60);
      if (name.length < 2) {
        return sendJson(res, 400, { error: "لطفاً نام خود را وارد کنید." }), true;
      }
      user.name = name;
      user.address = String(body.address ?? user.address ?? "").trim().slice(0, 260);
      user.updatedAt = new Date().toISOString();
      await saveDb();
      return sendJson(res, 200, { ok: true, customer: sanitizeCustomer(user) }), true;
    }

    if (method === "POST" && pathname === "/api/auth/change-password") {
      const user = getCustomer(req);
      if (!user) return sendJson(res, 401, { error: "لطفاً وارد حساب شوید." }), true;
      const body = await readJsonBody(req, 64 * 1024);
      if (!verifyPassword(body.currentPassword || "", user.passwordHash)) {
        return sendJson(res, 400, { error: "رمز فعلی درست نیست." }), true;
      }
      const password = validateCustomerPassword(body.newPassword || "");
      setCustomerPassword(user, password);
      await saveDb();
      const token = createCustomerToken(user);
      return (
        sendJson(
          res,
          200,
          { ok: true, customer: sanitizeCustomer(user) },
          { "Set-Cookie": customerCookieHeader(req, token, 30 * 24 * 3600) }
        ),
        true
      );
    }

    if (method === "GET" && pathname === "/api/auth/orders") {
      const user = getCustomer(req);
      if (!user) return sendJson(res, 401, { error: "لطفاً وارد حساب شوید." }), true;
      const db = getDb();
      const orders = db.orders
        .filter((order) => order.userId === user.id)
        .slice(0, 50)
        .map((order) => sanitizeOrderForCustomer(order, true));
      return sendJson(res, 200, { orders }), true;
    }

    // Create new order
    if (method === "POST" && pathname === "/api/orders") {
      const rate = hit(`order:${clientIp(req)}`, ORDER_LIMIT);
      if (!rate.allowed) {
        return tooManyRequests(
          res,
          rate,
          "تعداد سفارش‌های ثبت‌شده از این دستگاه بیش از حد مجاز است. لطفاً چند دقیقه بعد تلاش کنید یا تلفنی تماس بگیرید."
        );
      }
      const db = getDb();
      if (!db.settings.acceptingOrders) {
        return (
          sendJson(res, 403, {
            error: "در حال حاضر ثبت سفارش آنلاین موقتاً متوقف شده است. لطفاً تلفنی تماس بگیرید.",
          }),
          true
        );
      }
      if (!isStoreOpen(db.settings)) {
        sendJson(res, 403, {
          error:
            "ساعت کاری رستوران تمام شده است؛ ثبت سفارش آنلاین فقط در ساعات کاری فعال است. لطفاً تلفنی سفارش دهید.",
        });
        return true;
      }

      const body = await readJsonBody(req);
      const orderType = body.orderType;
      if (!["dine_in", "pickup", "delivery"].includes(orderType)) {
        return sendJson(res, 400, { error: "نوع سفارش نامعتبر است." }), true;
      }

      const customer = getCustomer(req);
      const branch = resolveBranch(body.branchId);
      const tableNumber = normalizeDigits(body.tableNumber || "").trim().slice(0, 12);
      const customerName = String(body.customerName || customer?.name || "").trim().slice(0, 60);
      const customerPhone = normalizePhone(body.customerPhone || customer?.phone || "").slice(0, 20);
      const address = String(body.address || customer?.address || "").trim().slice(0, 260);
      const pickupTime = String(body.pickupTime || "فوری (حدود ۲۵ دقیقه)").trim().slice(0, 40);
      const notes = String(body.notes || "").trim().slice(0, 300);

      if (orderType === "dine_in" && !tableNumber) {
        return sendJson(res, 400, { error: "لطفاً شماره میز خود را وارد کنید." }), true;
      }
      if (orderType === "pickup") {
        if (!customerName) return sendJson(res, 400, { error: "لطفاً نام خود را وارد کنید." }), true;
        if (!isValidIranPhone(customerPhone)) {
          return sendJson(res, 400, { error: "لطفاً شماره تماس معتبر (مثلاً ۰۹۱۴...) وارد کنید." }), true;
        }
      }
      if (orderType === "delivery") {
        if (!customerName) return sendJson(res, 400, { error: "لطفاً نام تحویل‌گیرنده را وارد کنید." }), true;
        if (!isValidIranPhone(customerPhone)) {
          return sendJson(res, 400, { error: "لطفاً شماره موبایل ۱۱ رقمی معتبر (مثلاً ۰۹۱۴...) وارد کنید." }), true;
        }
        if (address.length < 5) {
          return sendJson(res, 400, { error: "لطفاً آدرس دقیق ارسال در اردبیل را وارد کنید." }), true;
        }
      }

      if (!Array.isArray(body.items) || body.items.length === 0) {
        sendJson(res, 400, { error: "سبد سفارش خالی است." });
        return true;
      }
      if (body.items.length > 40) {
        sendJson(res, 400, { error: "تعداد خطوط سفارش بیش از حد مجاز است." });
        return true;
      }

      const resolvedItems = [];
      let subtotal = 0;
      let totalQty = 0;
      for (const line of body.items) {
        const qty = Math.max(1, Math.min(50, Math.floor(Number(line.qty) || 1)));
        totalQty += qty;
        if (totalQty > 200) {
          sendJson(res, 400, { error: "تعداد اقلام سفارش بیش از حد مجاز است." });
          return true;
        }
        const item = resolveMenuItem(line.id);
        if (!item) {
          return sendJson(res, 400, { error: `آیتم نامعتبر در سبد: ${line.id}` }), true;
        }
        if (!item.available) {
          return (
            sendJson(res, 400, { error: `متاسفانه «${item.name}» در حال حاضر ناموجود است.` }),
            true
          );
        }

        const rawAddonIds = Array.isArray(line.addonIds) ? line.addonIds : [];
        const uniqueAddonIds = [...new Set(rawAddonIds)].slice(0, 3);
        const resolvedAddons = [];
        let addonsPrice = 0;
        for (const aid of uniqueAddonIds) {
          const addon = resolveAddon(aid);
          if (addon) {
            resolvedAddons.push(addon);
            addonsPrice += addon.price;
          }
        }

        const unitPrice = item.price + addonsPrice;
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        resolvedItems.push({
          id: item.id,
          baseId: item.baseId,
          name: item.name,
          qty,
          basePrice: item.price,
          addons: resolvedAddons,
          unitPrice,
          lineTotal,
          isDouble: item.isDouble,
        });
      }

      const paymentMethod = ["pay_at_location", "online_gateway"].includes(body.paymentMethod)
        ? body.paymentMethod
        : "card_to_card";
      if (paymentMethod === "online_gateway" && !db.settings.onlinePaymentEnabled) {
        return sendJson(res, 400, { error: "پرداخت آنلاین هنوز فعال نشده است.", code: "GATEWAY_NOT_CONFIGURED" }), true;
      }
      if (paymentMethod === "pay_at_location" && !db.settings.allowPayAtLocation) {
        return sendJson(res, 400, { error: "در حال حاضر فقط پرداخت کارت‌به‌کارت فعال است." }), true;
      }
      if (paymentMethod === "card_to_card" && !String(db.settings.cardNumber || "").trim()) {
        sendJson(res, 400, {
          error:
            "پرداخت کارت‌به‌کارت هنوز تنظیم نشده است؛ لطفاً «پرداخت در محل» را انتخاب کنید یا تلفنی سفارش دهید.",
        });
        return true;
      }

      let receiptImageUrl = null;
      const receiptRefCode = normalizeDigits(body.receiptRefCode || "").trim().slice(0, 32);

      if (body.receiptImageDataUrl) {
        receiptImageUrl = saveReceiptDataUrl(body.receiptImageDataUrl);
      }

      if (paymentMethod === "card_to_card" && !receiptImageUrl && !receiptRefCode) {
        return (
          sendJson(res, 400, {
            error: "برای ثبت سفارش کارت‌به‌کارت، تصویر فیش واریزی یا شماره پیگیری / ۴ رقم آخر کارت را وارد کنید.",
          }),
          true
        );
      }

      let deliveryFee = 0;
      if (orderType === "delivery") {
        const freeThreshold = Number(db.settings.freeDeliveryThreshold) || 0;
        deliveryFee = freeThreshold > 0 && subtotal >= freeThreshold ? 0 : Number(db.settings.deliveryFee) || 0;
      }
      const total = subtotal + deliveryFee;

      const now = new Date().toISOString();
      const orderCode = createOrderCode(db);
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
        estimatedPrepMinutes: db.settings.estimatedPrepMinutes || 25,
        statusHistory: [
          {
            status: initialStatus,
            at: now,
            label: ORDER_STATUS_LABELS[initialStatus],
          },
        ],
      };

      if (customer) {
        let profileChanged = false;
        if (customerName && customer.name !== customerName) {
          customer.name = customerName;
          profileChanged = true;
        }
        if (orderType === "delivery" && address && customer.address !== address) {
          customer.address = address;
          profileChanged = true;
        }
        if (profileChanged) customer.updatedAt = now;
      }

      db.orders.unshift(order);
      await saveDb();

      broadcastAdminEvent("order:created", { order });

      return sendJson(res, 201, { order, trackingToken }), true;
    }

    // Track single order
    const orderGetMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
    if (method === "GET" && orderGetMatch) {
      const lookup = hit(`lookup:${clientIp(req)}`, LOOKUP_LIMIT);
      if (!lookup.allowed) {
        return tooManyRequests(
          res,
          lookup,
          "تعداد جستجوی سفارش بیش از حد مجاز است. لطفاً چند دقیقه بعد تلاش کنید."
        );
      }
      const order = findOrderByCode(orderGetMatch[1]);
      if (!order) {
        sendJson(res, 404, { error: "سفارشی با این کد پیگیری پیدا نشد." });
        return true;
      }
      const token = urlObj.searchParams.get("token");
      const customer = getCustomer(req);
      const fullAccess =
        isAdminAuthenticated(req) ||
        tokenMatches(token, order.trackingToken) ||
        Boolean(customer && order.userId === customer.id);
      if (!fullAccess) {
        sendJson(res, 403, {
          error:
            "برای دیدن وضعیت این سفارش باید از همان دستگاهی که سفارش ثبت شده استفاده کنید. اگر دستگاه را عوض کرده‌اید، با شعبه تماس بگیرید.",
        });
        return true;
      }
      sendJson(res, 200, { order: sanitizeOrderForCustomer(order, fullAccess) });
      return true;
    }

    // Serve order receipt
    const receiptViewMatch = pathname.match(/^\/api\/orders\/([^/]+)\/receipt$/);
    if (method === "GET" && receiptViewMatch) {
      const order = findOrderByCode(receiptViewMatch[1]);
      if (!order) {
        sendJson(res, 404, { error: "سفارش پیدا نشد." });
        return true;
      }
      const customer = getCustomer(req);
      const allowed =
        isAdminAuthenticated(req) ||
        tokenMatches(urlObj.searchParams.get("token"), order.trackingToken) ||
        Boolean(customer && order.userId === customer.id);
      if (!allowed) {
        sendJson(res, 403, { error: "دسترسی به تصویر فیش مجاز نیست." });
        return true;
      }
      if (!order.receiptImageUrl) {
        sendJson(res, 404, { error: "فیشی برای این سفارش ثبت نشده است." });
        return true;
      }
      const filename = path.basename(order.receiptImageUrl);
      if (!/^receipt-[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
        sendJson(res, 404, { error: "فایل یافت نشد." });
        return true;
      }
      return streamUploadFile(res, filename, "private, max-age=300");
    }

    // Re-upload receipt
    const receiptPostMatch = pathname.match(/^\/api\/orders\/([^/]+)\/receipt$/);
    if (method === "POST" && receiptPostMatch) {
      const order = findOrderByCode(receiptPostMatch[1]);
      if (!order) {
        return sendJson(res, 404, { error: "سفارش پیدا نشد." }), true;
      }
      const body = await readJsonBody(req);
      const customer = getCustomer(req);
      const allowed =
        tokenMatches(body.trackingToken, order.trackingToken) ||
        Boolean(customer && order.userId === customer.id);
      if (!allowed) {
        return sendJson(res, 403, { error: "دسترسی مجاز نیست." }), true;
      }
      const receiptRefCode = normalizeDigits(body.receiptRefCode || "").trim().slice(0, 32);
      const prevReceipt = order.receiptImageUrl;
      const receiptImageUrl = body.receiptImageDataUrl
        ? saveReceiptDataUrl(body.receiptImageDataUrl)
        : order.receiptImageUrl;

      if (!receiptImageUrl && !receiptRefCode) {
        return sendJson(res, 400, { error: "لطفاً تصویر فیش جدید یا کد پیگیری را وارد کنید." }), true;
      }

      const now = new Date().toISOString();
      if (receiptImageUrl) {
        order.receiptImageUrl = receiptImageUrl;
        if (prevReceipt && prevReceipt !== receiptImageUrl) cleanupOrderReceipt(prevReceipt);
      }
      if (receiptRefCode) order.receiptRefCode = receiptRefCode;
      order.paymentStatus = "pending_verification";
      order.status = "awaiting_payment";
      order.rejectReason = null;
      order.updatedAt = now;
      order.statusHistory.push({
        status: "awaiting_payment",
        at: now,
        label: "ارسال مجدد فیش واریزی",
      });

      await saveDb();
      broadcastAdminEvent("order:updated", { order });
      return sendJson(res, 200, { order }), true;
    }


    // Online payment gateway (infrastructure; disabled until configured).
    // See cloudflare/PAYMENT_GATEWAY.md. Adapter interface:
    //   createPayment({ amount, orderCode, callbackUrl, mobile }) -> { redirectUrl, authority }
    //   verifyPayment({ authority, amount, params }) -> { ok, refId }
    const gatewayAdapter = () => {
      if (!db.settings.onlinePaymentEnabled || !db.settings.gatewayProvider) return null;
      if (!process.env.GATEWAY_MERCHANT_ID) return null;
      // TODO(gateway): return the real adapter for db.settings.gatewayProvider.
      return null;
    };
    if (!Array.isArray(db.payments)) db.payments = [];

    if (method === "POST" && pathname === "/api/payments/create") {
      const body = await readJsonBody(req);
      const order = findOrderByCode(String(body.orderCode || ""));
      const customer = getCustomer(req);
      const owns = order && (tokenMatches(body.trackingToken, order.trackingToken) ||
        Boolean(customer && order.userId === customer.id));
      if (!order || !owns) return sendJson(res, 404, { error: "سفارش پیدا نشد." }), true;
      if (order.paymentMethod !== "online_gateway" || order.paymentStatus === "paid") {
        return sendJson(res, 400, { error: "این سفارش نیازمند پرداخت آنلاین نیست." }), true;
      }
      const adapter = gatewayAdapter();
      if (!adapter) {
        return sendJson(res, 501, { error: "درگاه پرداخت آنلاین هنوز فعال نشده است.", code: "GATEWAY_NOT_CONFIGURED" }), true;
      }
      const origin = `https://${req.headers.host}`;
      const created = await adapter.createPayment({
        amount: order.total, orderCode: order.orderCode,
        callbackUrl: `${origin}/api/payments/callback/${db.settings.gatewayProvider}`,
        mobile: order.customerPhone,
      });
      const now = new Date().toISOString();
      db.payments.push({
        id: crypto.randomUUID(), orderId: order.id, orderCode: order.orderCode,
        provider: db.settings.gatewayProvider, authority: created.authority || null,
        amount: order.total, status: "pending", refId: null, createdAt: now, updatedAt: now,
      });
      await saveDb();
      return sendJson(res, 200, { redirectUrl: created.redirectUrl, authority: created.authority || null }), true;
    }

    const paymentCallbackMatch = pathname.match(/^\/api\/payments\/callback\/([a-z]+)$/);
    if (paymentCallbackMatch && (method === "GET" || method === "POST")) {
      const redirectResult = (status, code) => {
        res.writeHead(302, { Location: `/payment/result?status=${status}${code ? `&code=${code}` : ""}` });
        res.end();
        return true;
      };
      const adapter = gatewayAdapter();
      if (!adapter) return redirectResult("unavailable");
      const params = Object.fromEntries(url.searchParams.entries());
      const authority = params.Authority || params.authority || params.trackId || "";
      const attempt = [...db.payments].reverse().find((a) => a.authority === authority);
      if (!attempt) return redirectResult("failed");
      const order = db.orders.find((o) => o.id === attempt.orderId);
      if (!order) return redirectResult("failed");
      if (order.paymentStatus === "paid") return redirectResult("success", order.orderCode);
      const verified = await adapter.verifyPayment({ authority, amount: attempt.amount, params });
      const now = new Date().toISOString();
      attempt.status = verified.ok ? "paid" : "failed";
      attempt.refId = verified.refId || null;
      attempt.updatedAt = now;
      if (!verified.ok) { await saveDb(); return redirectResult("failed", order.orderCode); }
      order.paymentStatus = "paid";
      order.status = "confirmed";
      order.statusHistory.push({ status: "confirmed", at: now, label: "پرداخت آنلاین موفق — در صف آشپزخانه" });
      order.updatedAt = now;
      await saveDb();
      broadcastAdminEvent("order:updated", { order });
      return redirectResult("success", order.orderCode);
    }

    const paymentStatusMatch = pathname.match(/^\/api\/payments\/status\/([^/]+)$/);
    if (method === "GET" && paymentStatusMatch) {
      const order = findOrderByCode(decodeURIComponent(paymentStatusMatch[1]));
      const customer = getCustomer(req);
      const owns = order && (tokenMatches(url.searchParams.get("token"), order.trackingToken) ||
        Boolean(customer && order.userId === customer.id));
      if (!order || !owns) return sendJson(res, 404, { error: "سفارش پیدا نشد." }), true;
      return sendJson(res, 200, { orderCode: order.orderCode, paymentStatus: order.paymentStatus, status: order.status }), true;
    }

    // Admin login
    if (method === "POST" && pathname === "/api/admin/login") {
      const loginKey = `login:${clientIp(req)}`;
      const rate = hit(loginKey, LOGIN_LIMIT);
      if (!rate.allowed) {
        return tooManyRequests(
          res,
          rate,
          "تلاش‌های ورود بیش از حد مجاز است. ده دقیقه بعد دوباره تلاش کنید."
        );
      }
      const body = await readJsonBody(req, 64 * 1024);
      const db = getDb();
      if (!db.adminPinHash) {
        sendJson(res, 503, {
          error:
            "رمز ادمین روی این سرور تنظیم نشده است. فایل data/INITIAL_ADMIN_PIN.txt را بررسی کنید.",
        });
        return true;
      }
      if (!verifyPin(body.pin || "", db.adminPinHash)) {
        sendJson(res, 401, { error: "رمز عبور اشتباه است." });
        return true;
      }
      resetRateLimit(loginKey);
      const token = createAdminToken();
      sendJson(
        res,
        200,
        { ok: true, mustChangePin: Boolean(db.mustChangePin) },
        { "Set-Cookie": adminCookieHeader(req, token, 7 * 24 * 3600) }
      );
      return true;
    }

    if (method === "POST" && pathname === "/api/admin/logout") {
      sendJson(res, 200, { ok: true }, { "Set-Cookie": adminCookieHeader(req, "", 0) });
      return true;
    }

    if (method === "GET" && pathname === "/api/admin/me") {
      const authenticated = isAdminAuthenticated(req);
      sendJson(res, 200, {
        authenticated,
        mustChangePin: authenticated ? Boolean(getDb().mustChangePin) : false,
      });
      return true;
    }

    // Authenticated admin endpoints
    if (pathname.startsWith("/api/admin/")) {
      if (!isAdminAuthenticated(req)) {
        sendJson(res, 401, { error: "لطفاً ابتدا وارد پنل مدیریت شوید." });
        return true;
      }

      const adminDb = getDb();
      const isPinEndpoint = pathname === "/api/admin/pin";

      if (adminDb.mustChangePin && !isPinEndpoint) {
        sendJson(res, 403, {
          error: "برای ادامه باید رمز عبور ادمین را تغییر دهید.",
          code: "PIN_CHANGE_REQUIRED",
        });
        return true;
      }

      if (method === "POST" && isPinEndpoint) {
        const body = await readJsonBody(req, 64 * 1024);
        if (!adminDb.mustChangePin && !verifyPin(body.currentPin || "", adminDb.adminPinHash)) {
          sendJson(res, 400, { error: "رمز فعلی درست نیست." });
          return true;
        }
        await setAdminPin(body.newPin);
        const token = createAdminToken();
        sendJson(
          res,
          200,
          { ok: true, mustChangePin: false },
          { "Set-Cookie": adminCookieHeader(req, token, 7 * 24 * 3600) }
        );
        return true;
      }

      if (method === "GET" && pathname === "/api/admin/events") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        });
        res.write(`event: hello\ndata: ${JSON.stringify({ ok: true, time: Date.now() })}\n\n`);
        registerSseClient(res);
        const keepalive = setInterval(() => {
          try {
            res.write(": keepalive\n\n");
          } catch {
            clearInterval(keepalive);
          }
        }, 25000);
        res.on("close", () => clearInterval(keepalive));
        return true;
      }

      if (method === "GET" && pathname === "/api/admin/orders") {
        const db = getDb();
        let orders = db.orders;
        const statusFilter = urlObj.searchParams.get("status");
        const typeFilter = urlObj.searchParams.get("orderType");
        const branchFilter = urlObj.searchParams.get("branchId");
        const q = normalizeDigits(urlObj.searchParams.get("q") || "").trim().toLowerCase();

        if (statusFilter && statusFilter !== "all") {
          orders = orders.filter((o) => o.status === statusFilter);
        }
        if (typeFilter && typeFilter !== "all") {
          orders = orders.filter((o) => o.orderType === typeFilter);
        }
        if (branchFilter && branchFilter !== "all") {
          orders = orders.filter((o) => (o.branchId || "central") === branchFilter);
        }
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

        return sendJson(res, 200, { orders }), true;
      }

      if (method === "GET" && pathname === "/api/admin/stats") {
        const db = getDb();
        const todayKey = tehranDateKey();
        const orders = db.orders;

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
          (o) =>
            o.paymentMethod === "card_to_card" &&
            o.paymentStatus === "pending_verification" &&
            o.status !== "cancelled"
        ).length;
        const activeKitchen = orders.filter((o) =>
          ["confirmed", "preparing", "ready"].includes(o.status)
        ).length;

        const avgOrderValue =
          nonCancelled.length > 0 ? Math.round(totalRevenue / nonCancelled.length) : 0;

        const byType = { dine_in: 0, pickup: 0, delivery: 0 };
        const byBranch = { central: 0, express: 0 };
        const itemSales = {};
        for (const o of nonCancelled) {
          if (byType[o.orderType] != null) byType[o.orderType]++;
          const bKey = o.branchId || "central";
          if (byBranch[bKey] != null) byBranch[bKey]++;
          for (const line of o.items || []) {
            if (!itemSales[line.name]) {
              itemSales[line.name] = { name: line.name, qty: 0, revenue: 0 };
            }
            itemSales[line.name].qty += line.qty;
            itemSales[line.name].revenue += line.lineTotal;
          }
        }
        const topItems = Object.values(itemSales)
          .sort((a, b) => b.qty - a.qty)
          .slice(0, 6);

        const daily = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date(Date.now() - i * 86400_000);
          const key = tehranDateKey(d);
          const label = new Intl.DateTimeFormat("fa-IR", {
            timeZone: "Asia/Tehran",
            month: "numeric",
            day: "numeric",
          }).format(d);
          const dayOrders = nonCancelled.filter((o) => tehranDateKey(o.createdAt) === key);
          daily.push({
            key,
            label,
            count: dayOrders.length,
            revenue: dayOrders.reduce((s, o) => s + (o.total || 0), 0),
          });
        }

        return (
          sendJson(res, 200, {
            todayOrders: todayValid.length,
            todayRevenue,
            totalOrders: nonCancelled.length,
            totalRevenue,
            avgOrderValue,
            pendingReceipts,
            activeKitchen,
            byType,
            byBranch,
            topItems,
            daily,
          }),
          true
        );
      }

      const adminOrderMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
      if (method === "PATCH" && adminOrderMatch) {
        const db = getDb();
        const id = adminOrderMatch[1];
        const order = db.orders.find((o) => o.id === id || o.orderCode === id);
        if (!order) {
          return sendJson(res, 404, { error: "سفارش یافت نشد." }), true;
        }
        const body = await readJsonBody(req);
        const now = new Date().toISOString();

        if (body.action === "approve_receipt") {
          order.paymentStatus = "verified";
          order.rejectReason = null;
          order.status = body.nextStatus || "preparing";
          order.statusHistory.push({
            status: order.status,
            at: now,
            label: "تایید فیش واریزی و شروع آماده‌سازی",
          });
        } else if (body.action === "reject_receipt") {
          order.paymentStatus = "rejected";
          order.status = "awaiting_payment";
          order.rejectReason = String(body.reason || "فیش واریزی تایید نشد. لطفاً مجدداً بررسی کنید.").slice(0, 200);
          order.statusHistory.push({
            status: "awaiting_payment",
            at: now,
            label: `رد فیش: ${order.rejectReason}`,
          });
        } else {
          if (body.status && ORDER_STATUS_LABELS[body.status]) {
            order.status = body.status;
            order.statusHistory.push({
              status: body.status,
              at: now,
              label: ORDER_STATUS_LABELS[body.status],
            });
            if (body.status === "cancelled" && body.reason) {
              order.rejectReason = String(body.reason).slice(0, 200);
            }
          }
          if (body.paymentStatus) {
            order.paymentStatus = body.paymentStatus;
          }
          if (typeof body.estimatedPrepMinutes === "number") {
            order.estimatedPrepMinutes = body.estimatedPrepMinutes;
          }
        }

        order.updatedAt = now;
        await saveDb();
        broadcastAdminEvent("order:updated", { order });
        return sendJson(res, 200, { order }), true;
      }

      if (method === "DELETE" && adminOrderMatch) {
        const db = getDb();
        const id = adminOrderMatch[1];
        const idx = db.orders.findIndex((o) => o.id === id || o.orderCode === id);
        if (idx === -1) {
          return sendJson(res, 404, { error: "سفارش یافت نشد." }), true;
        }
        const [removed] = db.orders.splice(idx, 1);
        cleanupOrderReceipt(removed?.receiptImageUrl);
        await saveDb();
        broadcastAdminEvent("order:deleted", { id: removed.id });
        return sendJson(res, 200, { ok: true }), true;
      }

      // Create custom menu item
      if (method === "POST" && pathname === "/api/admin/menu/items") {
        const body = await readJsonBody(req);
        const db = getDb();
        const category = VALID_CATEGORIES.includes(body.category) ? body.category : "burgers";
        const name = String(body.name || "").trim().slice(0, 80);
        if (name.length < 2) {
          return sendJson(res, 400, { error: "لطفاً نام محصول را (حداقل ۲ کاراکتر) وارد کنید." }), true;
        }
        const price = Number(normalizeDigits(String(body.price || "")).replace(/[^\d]/g, ""));
        if (!price || price <= 0) {
          return sendJson(res, 400, { error: "لطفاً قیمت معتبر (بیشتر از صفر) وارد کنید." }), true;
        }
        let doublePrice = null;
        if (body.doublePrice !== undefined && body.doublePrice !== null && String(body.doublePrice).trim() !== "") {
          const dp = Number(normalizeDigits(String(body.doublePrice)).replace(/[^\d]/g, ""));
          if (dp > 0) doublePrice = dp;
        }

        let image = null;
        if (body.imageDataUrl) {
          image = saveFoodImageDataUrl(body.imageDataUrl);
        } else if (body.image !== undefined) {
          const cleanImg = sanitizeFoodImageUrl(body.image);
          if (cleanImg !== undefined) image = cleanImg;
        }

        const icon =
          typeof body.icon === "string" && body.icon.trim()
            ? body.icon.trim().slice(0, 16)
            : null;
        const art = sanitizeArt(body.art, categoryDefaultKind(category));
        const ingredients = sanitizeIngredients(body.ingredients) || [];
        const note =
          typeof body.note === "string" && body.note.trim()
            ? body.note.trim().slice(0, 120)
            : null;
        const badge = sanitizeBadge(body.badge) ?? null;
        const moods = sanitizeMoods(body.moods) || ["classic"];

        const item = {
          id: `item-${crypto.randomBytes(4).toString("hex")}`,
          category,
          name,
          price,
          doublePrice,
          badge,
          image,
          icon,
          art,
          moods,
          ingredients,
          note,
          available: body.available !== false,
          isCustom: true,
          createdAt: new Date().toISOString(),
        };

        db.customItems = db.customItems || [];
        db.customItems.push(item);
        await saveDb();
        broadcastAdminEvent("menu:updated", {
          menuOverrides: db.menuOverrides,
          customItems: db.customItems,
        });
        return (
          sendJson(res, 201, {
            item,
            menuOverrides: db.menuOverrides,
            customItems: db.customItems,
          }),
          true
        );
      }

      const deleteMenuItemMatch = pathname.match(/^\/api\/admin\/menu\/items\/([^/]+)$/);
      if (method === "DELETE" && deleteMenuItemMatch) {
        const db = getDb();
        const itemId = decodeURIComponent(deleteMenuItemMatch[1]);
        if (isBaseMenuItem(itemId)) {
          return (
            sendJson(res, 400, {
              error: "آیتم‌های پایه منو را نمی‌توان حذف کرد؛ می‌توانید وضعیت آن را ناموجود کنید.",
            }),
            true
          );
        }
        db.customItems = db.customItems || [];
        const idx = db.customItems.findIndex((i) => i.id === itemId);
        if (idx === -1) {
          return sendJson(res, 404, { error: "محصول یافت نشد." }), true;
        }
        const [removed] = db.customItems.splice(idx, 1);
        if (db.menuOverrides?.[itemId]) delete db.menuOverrides[itemId];
        cleanupUnusedFoodUpload(removed?.image);
        await saveDb();
        broadcastAdminEvent("menu:updated", {
          menuOverrides: db.menuOverrides,
          customItems: db.customItems,
        });
        return (
          sendJson(res, 200, {
            ok: true,
            menuOverrides: db.menuOverrides,
            customItems: db.customItems,
          }),
          true
        );
      }

      if (method === "PUT" && pathname === "/api/admin/menu") {
        const body = await readJsonBody(req);
        const db = getDb();
        db.customItems = db.customItems || [];
        db.menuOverrides = db.menuOverrides || {};

        if (body.reset) {
          const oldUploads = Object.values(db.menuOverrides)
            .map((ov) => ov?.image)
            .filter(Boolean);
          db.menuOverrides = {};
          oldUploads.forEach((u) => cleanupUnusedFoodUpload(u));
        } else if (body.itemId) {
          const customIdx = db.customItems.findIndex((i) => i.id === body.itemId);
          const isBase = isBaseMenuItem(body.itemId);
          if (customIdx === -1 && !isBase) {
            return sendJson(res, 404, { error: "محصول مورد نظر یافت نشد." }), true;
          }

          const target =
            customIdx >= 0
              ? { ...db.customItems[customIdx] }
              : { ...(db.menuOverrides[body.itemId] || {}) };
          const previousImage = target.image;

          if (typeof body.available === "boolean") target.available = body.available;
          if (typeof body.name === "string" && body.name.trim().length >= 2) {
            target.name = body.name.trim().slice(0, 80);
          }
          if (customIdx >= 0 && VALID_CATEGORIES.includes(body.category)) {
            target.category = body.category;
          }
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
            target.image = saveFoodImageDataUrl(body.imageDataUrl);
          } else if (body.image !== undefined) {
            const cleanImg = sanitizeFoodImageUrl(body.image);
            if (cleanImg !== undefined) target.image = cleanImg;
          }

          if (body.icon !== undefined) {
            target.icon =
              typeof body.icon === "string" && body.icon.trim()
                ? body.icon.trim().slice(0, 16)
                : null;
          }
          if (body.art !== undefined) {
            target.art = sanitizeArt(body.art, categoryDefaultKind(target.category || "burgers"));
          }
          if (body.ingredients !== undefined) {
            const cleanIng = sanitizeIngredients(body.ingredients);
            if (cleanIng) target.ingredients = cleanIng;
          }
          if (body.note !== undefined) {
            target.note =
              typeof body.note === "string" && body.note.trim()
                ? body.note.trim().slice(0, 120)
                : null;
          }
          if (body.badge !== undefined) {
            const cleanBadge = sanitizeBadge(body.badge);
            if (cleanBadge !== undefined) target.badge = cleanBadge;
          }
          if (body.moods !== undefined) {
            const cleanMoods = sanitizeMoods(body.moods);
            if (cleanMoods) target.moods = cleanMoods;
          }

          if (customIdx >= 0) {
            db.customItems[customIdx] = target;
          } else {
            db.menuOverrides[body.itemId] = target;
          }

          if (previousImage && previousImage !== target.image) {
            cleanupUnusedFoodUpload(previousImage);
          }
        } else if (body.menuOverrides && typeof body.menuOverrides === "object") {
          db.menuOverrides = body.menuOverrides;
        }
        await saveDb();
        broadcastAdminEvent("menu:updated", {
          menuOverrides: db.menuOverrides,
          customItems: db.customItems,
        });
        return (
          sendJson(res, 200, {
            menuOverrides: db.menuOverrides,
            customItems: db.customItems,
          }),
          true
        );
      }

      // Manage burger add-ons
      if (method === "PUT" && pathname === "/api/admin/addons") {
        const body = await readJsonBody(req);
        const db = getDb();
        if (!Array.isArray(body.addons)) {
          return sendJson(res, 400, { error: "لیست افزودنی‌ها نامعتبر است." }), true;
        }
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
            id,
            name,
            price,
            category: a.category === "sauces" ? "sauces" : "toppings",
            available: a.available !== false,
          });
        }
        db.addons = cleaned;
        await saveDb();
        broadcastAdminEvent("menu:updated", { addons: db.addons });
        return sendJson(res, 200, { addons: db.addons }), true;
      }

      // Admin settings
      if (method === "PUT" && pathname === "/api/admin/settings") {
        const body = await readJsonBody(req);
        const db = getDb();
        const s = db.settings;

        if (["auto", "open", "closed"].includes(body.storeOpenOverride)) {
          s.storeOpenOverride = body.storeOpenOverride;
        }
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
          const mins = Math.max(5, Math.min(180, Number(normalizeDigits(String(body.estimatedPrepMinutes))) || 25));
          s.estimatedPrepMinutes = mins;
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

        await saveDb();

        broadcastAdminEvent("settings:updated", { settings: publicSettings(s) });

        sendJson(res, 200, { settings: publicSettings(s) });
        return true;
      }
    }

    return sendJson(res, 404, { error: "مسیر API یافت نشد." }), true;
  } catch (err) {
    const status = err?.status || 500;
    return sendJson(res, status, { error: err?.message || "خطای داخلی سرور" }), true;
  }
}
