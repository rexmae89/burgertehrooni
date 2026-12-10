export function normalizeDigits(str = "") {
  return String(str)
    .replace(/[۰-۹]/g, (d) => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)])
    .replace(/[٠-٩]/g, (d) => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
}

export const ORDER_TYPE_META = {
  dine_in: {
    id: "dine_in",
    label: "سالن (سر میز)",
    shortLabel: "سالن",
    emoji: "🍽️",
    badgeClass: "bg-sky-500/15 text-sky-400 border-sky-500/35",
  },
  pickup: {
    id: "pickup",
    label: "بیرون‌بر (تحویل حضوری)",
    shortLabel: "بیرون‌بر",
    emoji: "🛍️",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/35",
  },
  delivery: {
    id: "delivery",
    label: "ارسال با پیک",
    shortLabel: "پیک",
    emoji: "🛵",
    badgeClass: "bg-purple-500/15 text-purple-400 border-purple-500/35",
  },
};

export const ORDER_STATUS_META = {
  awaiting_payment: {
    label: "در انتظار تایید فیش",
    step: 0,
    badgeClass: "bg-amber-500/15 text-amber-500 border-amber-500/40",
  },
  confirmed: {
    label: "تایید شد — در صف پخت",
    step: 1,
    badgeClass: "bg-sky-500/15 text-sky-400 border-sky-500/40",
  },
  preparing: {
    label: "در حال پخت روی گریل",
    step: 2,
    badgeClass: "bg-orange-500/15 text-orange-400 border-orange-500/40",
  },
  ready: {
    label: "آماده تحویل / ارسال با پیک",
    step: 3,
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
  },
  completed: {
    label: "تحویل داده شد",
    step: 4,
    badgeClass: "bg-green-500/15 text-green-500 border-green-500/40",
  },
  cancelled: {
    label: "لغو شده",
    step: -1,
    badgeClass: "bg-red-500/15 text-red-400 border-red-500/40",
  },
};

export const PAYMENT_STATUS_META = {
  pending_verification: {
    label: "در انتظار تایید فیش",
    badgeClass: "bg-amber-500/15 text-amber-500 border-amber-500/40",
  },
  verified: {
    label: "فیش تایید شد",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
  },
  rejected: {
    label: "فیش رد شد",
    badgeClass: "bg-red-500/15 text-red-400 border-red-500/40",
  },
  pay_on_delivery: {
    label: "پرداخت در محل",
    badgeClass: "bg-slate-500/15 text-slate-400 border-slate-500/35",
  },
};

export function formatTimeFa(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function formatDateTimeFa(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function timeAgoFa(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "همین الان";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins.toLocaleString("fa-IR")} دقیقه پیش`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs.toLocaleString("fa-IR")} ساعت پیش`;
  const days = Math.floor(hrs / 24);
  return `${days.toLocaleString("fa-IR")} روز پیش`;
}

export async function compressImageToDataUrl(
  file,
  maxWidth = 1200,
  quality = 0.82,
  preserveAlpha = false
) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("خطا در خواندن فایل تصویر"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("فایل انتخاب‌شده یک تصویر معتبر نیست"));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const wantsAlpha =
          preserveAlpha && (file.type === "image/png" || file.type === "image/webp");
        const out = wantsAlpha
          ? canvas.toDataURL("image/webp", Math.max(quality, 0.86))
          : canvas.toDataURL("image/jpeg", quality);
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function requestJson(url, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    credentials: "include",
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data.error || "خطا در ارتباط با سرور"), {
      status: res.status,
      code: data.code,
    });
  }
  return data;
}

export const fetchBootstrap = () => requestJson("/api/bootstrap", { cache: "no-store" });
export const createPaymentApi = (orderCode, trackingToken) =>
  requestJson("/api/payments/create", {
    method: "POST",
    body: JSON.stringify({ orderCode, trackingToken }),
  });
export const createOrderApi = (payload) =>
  requestJson("/api/orders", { method: "POST", body: JSON.stringify(payload) });
export const fetchOrderApi = (code, token) =>
  requestJson(
    `/api/orders/${encodeURIComponent(code)}${token ? `?token=${encodeURIComponent(token)}` : ""}`
  );
export const reuploadReceiptApi = (code, payload) =>
  requestJson(`/api/orders/${encodeURIComponent(code)}/receipt`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const customerRegisterApi = (payload) =>
  requestJson("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
export const customerLoginApi = (payload) =>
  requestJson("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
export const customerLogoutApi = () =>
  requestJson("/api/auth/logout", { method: "POST" });
export const customerMeApi = () => requestJson("/api/auth/me");
export const customerUpdateProfileApi = (payload) =>
  requestJson("/api/auth/profile", { method: "PATCH", body: JSON.stringify(payload) });
export const customerChangePasswordApi = (payload) =>
  requestJson("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
export const customerOrdersApi = () => requestJson("/api/auth/orders");

export const adminLoginApi = (pin) =>
  requestJson("/api/admin/login", { method: "POST", body: JSON.stringify({ pin }) });
export const adminLogoutApi = () =>
  requestJson("/api/admin/logout", { method: "POST" });
export const adminMeApi = () => requestJson("/api/admin/me");
export const adminOrdersApi = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.status && params.status !== "all") qs.set("status", params.status);
  if (params.orderType && params.orderType !== "all") qs.set("orderType", params.orderType);
  if (params.branchId && params.branchId !== "all") qs.set("branchId", params.branchId);
  if (params.q) qs.set("q", params.q);
  const str = qs.toString();
  return requestJson(`/api/admin/orders${str ? `?${str}` : ""}`);
};
export const adminStatsApi = () => requestJson("/api/admin/stats");
export const adminPatchOrderApi = (id, payload) =>
  requestJson(`/api/admin/orders/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
export const adminDeleteOrderApi = (id) =>
  requestJson(`/api/admin/orders/${encodeURIComponent(id)}`, { method: "DELETE" });
export const adminUpdateMenuApi = (payload) =>
  requestJson("/api/admin/menu", { method: "PUT", body: JSON.stringify(payload) });
export const adminCreateMenuItemApi = (payload) =>
  requestJson("/api/admin/menu/items", { method: "POST", body: JSON.stringify(payload) });
export const adminDeleteMenuItemApi = (id) =>
  requestJson(`/api/admin/menu/items/${encodeURIComponent(id)}`, { method: "DELETE" });
export const adminUpdateAddonsApi = (addons) =>
  requestJson("/api/admin/addons", { method: "PUT", body: JSON.stringify({ addons }) });
export const adminUpdateSettingsApi = (payload) =>
  requestJson("/api/admin/settings", { method: "PUT", body: JSON.stringify(payload) });
export const adminChangePinApi = (payload) =>
  requestJson("/api/admin/pin", { method: "POST", body: JSON.stringify(payload) });

export const orderReceiptUrl = (orderCode, token) =>
  `/api/orders/${encodeURIComponent(orderCode)}/receipt${
    token ? `?token=${encodeURIComponent(token)}` : ""
  }`;
