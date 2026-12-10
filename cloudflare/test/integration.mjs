/* Integration test against a locally running Worker (wrangler dev --local).
   Expects admin seeded with ADMIN_PIN from env (default test pin below). */
const base = process.env.BASE_URL || "http://127.0.0.1:8787";
const adminPin = process.env.ADMIN_PIN || "246810-test";
let passed = 0;
function assert(cond, label, extra = "") {
  if (!cond) throw new Error(`FAIL ${label} ${extra}`);
  passed++;
  console.log(`ok - ${label}`);
}
function cookieFrom(res) {
  return (res.headers.get("set-cookie") || "").split(";")[0];
}
async function req(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data, cookie: cookieFrom(res) };
}
// 1x1 transparent PNG
const tinyPng =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

let r = await req("/api/health");
assert(r.res.status === 200 && r.data.ok, "health");
r = await req("/api/bootstrap");
assert(r.res.status === 200 && r.data.settings && Array.isArray(r.data.addons), "bootstrap");
r = await req("/api/auth/me");
assert(r.data.authenticated === false, "guest me");

// Admin login + open store + card number for receipt flow
r = await req("/api/admin/login", { method: "POST", body: { pin: "wrong" } });
assert(r.res.status === 401, "admin wrong pin rejected");
r = await req("/api/admin/login", { method: "POST", body: { pin: adminPin } });
assert(r.res.status === 200, "admin login", JSON.stringify(r.data));
const adminCookie = r.cookie;
assert(adminCookie.startsWith("tb_admin_token="), "admin cookie set");
r = await req("/api/admin/me", { cookie: adminCookie });
assert(r.data.authenticated === true, "admin me");
r = await req("/api/admin/settings", {
  method: "PUT", cookie: adminCookie,
  body: { storeOpenOverride: "open", acceptingOrders: true, allowPayAtLocation: true, cardNumber: "6037000000000000", cardOwner: "تست", bankName: "تست" },
});
assert(r.res.status === 200 && r.data.settings.storeOpenOverride === "open", "admin settings PUT");

// Guest order (pay at location)
r = await req("/api/orders", {
  method: "POST",
  body: { branchId: "central", orderType: "pickup", customerName: "مشتری تست", customerPhone: "09120000001", paymentMethod: "pay_at_location", items: [{ id: "tehrooni", qty: 1, addonIds: ["addon-gouda"] }] },
});
assert(r.res.status === 201, "guest order created", JSON.stringify(r.data));
const guestOrder = r.data.order;
const guestToken = r.data.trackingToken;
assert(guestOrder.total === guestOrder.subtotal && guestOrder.items[0].addons.length === 1, "guest order totals/addons");
r = await req(`/api/orders/${guestOrder.orderCode}`);
assert(r.res.status === 403, "order hidden without token");
r = await req(`/api/orders/${guestOrder.orderCode}?token=${guestToken}`);
assert(r.res.status === 200, "order visible with tracking token");

// Register + attach guest order
r = await req("/api/auth/register", {
  method: "POST",
  body: { name: "مشتری تست", phone: "+989120000001", password: "secret1", address: "آدرس اول", trackedOrders: [{ orderCode: guestOrder.orderCode, trackingToken: guestToken }] },
});
assert(r.res.status === 201 && r.data.attachedOrders === 1, "register + attach", JSON.stringify(r.data));
let customerCookie = r.cookie;
r = await req("/api/auth/register", { method: "POST", body: { name: "تکراری", phone: "09120000001", password: "secret2" } });
assert(r.res.status === 409, "duplicate phone 409");
r = await req("/api/auth/orders", { cookie: customerCookie });
assert(r.data.orders.length === 1, "account orders after attach");
r = await req(`/api/orders/${guestOrder.orderCode}`, { cookie: customerCookie });
assert(r.res.status === 200, "owner views order without token");

// Logged-in card-to-card order with receipt upload
r = await req("/api/orders", {
  method: "POST", cookie: customerCookie,
  body: { branchId: "central", orderType: "delivery", customerName: "مشتری تست", customerPhone: "09120000001", address: "آدرس جدید تست", paymentMethod: "card_to_card", receiptImageDataUrl: tinyPng, items: [{ id: "chef", qty: 1, addonIds: [] }] },
});
assert(r.res.status === 201 && r.data.order.userId && r.data.order.receiptImageUrl, "logged-in order + receipt upload", JSON.stringify(r.data).slice(0, 300));
const receiptOrder = r.data.order;
let img = await fetch(`${base}/api/orders/${receiptOrder.orderCode}/receipt`, { headers: { Cookie: customerCookie } });
assert(img.status === 200 && (img.headers.get("content-type") || "").includes("image/png"), "receipt GET as owner");
img = await fetch(`${base}${receiptOrder.receiptImageUrl}`);
assert(img.status === 403, "receipt upload URL blocked for guest");
img = await fetch(`${base}${receiptOrder.receiptImageUrl}`, { headers: { Cookie: adminCookie } });
assert(img.status === 200, "receipt upload URL ok for admin");
r = await req(`/api/orders/${receiptOrder.orderCode}/receipt`, { method: "POST", cookie: customerCookie, body: { receiptRefCode: "1234" } });
assert(r.res.status === 200, "receipt re-upload as owner");

// Profile + password change invalidates old session
r = await req("/api/auth/profile", { method: "PATCH", cookie: customerCookie, body: { name: "نام جدید", address: "آدرس پروفایل" } });
assert(r.res.status === 200 && r.data.customer.name === "نام جدید", "profile PATCH");
const oldCookie = customerCookie;
r = await req("/api/auth/change-password", { method: "POST", cookie: customerCookie, body: { currentPassword: "secret1", newPassword: "secret2" } });
assert(r.res.status === 200, "change password");
customerCookie = r.cookie;
r = await req("/api/auth/me", { cookie: oldCookie });
assert(r.data.authenticated === false, "old session invalidated");
r = await req("/api/auth/login", { method: "POST", body: { phone: "09120000001", password: "secret2" } });
assert(r.res.status === 200, "login with new password");
customerCookie = r.cookie;
r = await req("/api/auth/orders", { cookie: customerCookie });
assert(r.data.orders.length === 2, "order history after fresh login");

// Admin orders / stats / patch / delete
r = await req("/api/admin/orders", { cookie: adminCookie });
assert(r.res.status === 200 && r.data.orders.length === 2, "admin orders list");
r = await req("/api/admin/stats", { cookie: adminCookie });
assert(r.res.status === 200 && r.data.totalOrders === 2 && r.data.todayOrders === 2, "admin stats", JSON.stringify(r.data).slice(0, 200));
r = await req(`/api/admin/orders/${receiptOrder.id}`, { method: "PATCH", cookie: adminCookie, body: { action: "approve_receipt" } });
assert(r.res.status === 200 && r.data.order.paymentStatus === "verified" && r.data.order.status === "preparing", "admin approve receipt");
r = await req(`/api/admin/orders/${guestOrder.id}`, { method: "PATCH", cookie: adminCookie, body: { status: "ready" } });
assert(r.res.status === 200 && r.data.order.status === "ready", "admin patch status");

// Menu override + custom item create/delete + addons
r = await req("/api/admin/menu", { method: "PUT", cookie: adminCookie, body: { itemId: "tehrooni", price: 500000 } });
assert(r.res.status === 200 && r.data.menuOverrides.tehrooni.price === 500000, "admin menu override");
r = await req("/api/admin/menu/items", { method: "POST", cookie: adminCookie, body: { category: "burgers", name: "برگر تست", price: 100000, imageDataUrl: tinyPng } });
assert(r.res.status === 201 && r.data.item.image?.startsWith("/uploads/item-"), "admin custom item + image upload", JSON.stringify(r.data).slice(0, 300));
const customItem = r.data.item;
img = await fetch(`${base}${customItem.image}`);
assert(img.status === 200, "item image public via /uploads");
r = await req(`/api/admin/menu/items/${customItem.id}`, { method: "DELETE", cookie: adminCookie });
assert(r.res.status === 200, "admin custom item delete");
img = await fetch(`${base}${customItem.image}`);
assert(img.status === 404, "item image cleaned up after delete");
r = await req("/api/admin/addons", { method: "PUT", cookie: adminCookie, body: { addons: [{ id: "addon-gouda", name: "پنیر گودا", price: 65000, category: "toppings", available: true }] } });
assert(r.res.status === 200 && r.data.addons[0].price === 65000, "admin addons PUT");
r = await req("/api/bootstrap");
assert(r.data.menuOverrides.tehrooni.price === 500000 && r.data.addons[0].price === 65000, "bootstrap reflects admin changes");

// SSE events: hello + an order event after creating an order
{
  const ctrl = new AbortController();
  const res = await fetch(`${base}/api/admin/events`, { headers: { Cookie: adminCookie }, signal: ctrl.signal });
  assert(res.status === 200 && (res.headers.get("content-type") || "").includes("text/event-stream"), "admin events SSE opens");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  const readUntil = async (needle, timeoutMs) => {
    const start = Date.now();
    while (!text.includes(needle) && Date.now() - start < timeoutMs) {
      const { value, done } = await Promise.race([
        reader.read(),
        new Promise((res2) => setTimeout(() => res2({ done: false }), 3000)),
      ]);
      if (done) break;
      if (value) text += decoder.decode(value, { stream: true });
    }
    return text.includes(needle);
  };
  assert(await readUntil("event: hello", 5000), "SSE hello");
  await req("/api/orders", {
    method: "POST",
    body: { branchId: "central", orderType: "dine_in", tableNumber: "3", paymentMethod: "pay_at_location", items: [{ id: "classic-cheese", qty: 1, addonIds: [] }] },
  });
  assert(await readUntil("event: order:created", 10000), "SSE order:created delivered");
  ctrl.abort();
}

// Static assets / SPA fallback
let page = await fetch(`${base}/`);
assert(page.status === 200 && (await page.text()).includes("<div id=\"root\"") || page.status === 200, "index served");
page = await fetch(`${base}/admin`);
const adminHtml = await page.text();
assert(page.status === 200 && adminHtml.length > 100, "/admin served");
page = await fetch(`${base}/some/spa/route`);
assert(page.status === 200, "SPA fallback");

// Delete order
r = await req(`/api/admin/orders/${guestOrder.id}`, { method: "DELETE", cookie: adminCookie });
assert(r.res.status === 200, "admin order delete");
r = await req("/api/admin/logout", { method: "POST", cookie: adminCookie });
assert(r.res.status === 200, "admin logout");
r = await req("/api/auth/logout", { method: "POST", cookie: customerCookie });
assert(r.res.status === 200, "customer logout");

console.log(`\nALL ${passed} CHECKS PASSED`);
