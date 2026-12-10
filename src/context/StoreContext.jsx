import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { MENU, BRAND, DEFAULT_ADDONS, BRANCHES } from "../data/menuData.js";
import {
  fetchBootstrap,
  fetchOrderApi,
  customerRegisterApi,
  customerLoginApi,
  customerLogoutApi,
  customerMeApi,
  customerUpdateProfileApi,
  customerChangePasswordApi,
  customerOrdersApi,
} from "../utils/ordersApi.js";

const StoreContext = createContext(null);

const TEHRAN_TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function tehranClock(date = new Date()) {
  const parts = TEHRAN_TIME_FORMAT.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return { hour, minute };
}

function isWithinHours(hours, hourFloat) {
  const open = Number(hours?.open ?? 0);
  const close = Number(hours?.close ?? 24);
  if (!Number.isFinite(open) || !Number.isFinite(close) || open === close) return true;
  return close > open
    ? hourFloat >= open && hourFloat < close
    : hourFloat >= open || hourFloat < close;
}

const ALL_ITEMS = Object.values(MENU).flatMap((c) =>
  c.items.map((it) => ({ ...it, category: c.id }))
);

function mergeItemWithOverride(base, ov = {}) {
  return {
    ...base,
    name: typeof ov.name === "string" && ov.name.trim() ? ov.name : base.name,
    price: typeof ov.price === "number" && ov.price > 0 ? ov.price : base.price,
    doublePrice:
      ov.doublePrice === null
        ? null
        : typeof ov.doublePrice === "number" && ov.doublePrice > 0
        ? ov.doublePrice
        : base.doublePrice ?? null,
    available: (ov.available ?? base.available) !== false,
    image: ov.image !== undefined ? ov.image : base.image || null,
    icon: ov.icon !== undefined ? ov.icon : base.icon || null,
    art: ov.art !== undefined ? ov.art : base.art || { kind: "burger" },
    ingredients: Array.isArray(ov.ingredients) ? ov.ingredients : base.ingredients || [],
    note: ov.note !== undefined ? ov.note : base.note ?? null,
    badge: ov.badge !== undefined ? ov.badge : base.badge ?? null,
    moods: Array.isArray(ov.moods) ? ov.moods : base.moods || ["classic"],
  };
}

export function findItem(id, overrides = {}, customItems = []) {
  const findBase = (targetId) =>
    ALL_ITEMS.find((i) => i.id === targetId) ||
    customItems.find((i) => i.id === targetId);

  if (typeof id === "string" && id.endsWith("-double")) {
    const baseId = id.slice(0, -"-double".length);
    const baseItem = findBase(baseId);
    if (baseItem) {
      const merged = mergeItemWithOverride(baseItem, overrides[baseId]);
      if (merged.doublePrice) {
        return {
          ...merged,
          id,
          baseId,
          name: `${merged.name} (دبل)`,
          price: merged.doublePrice,
          isDouble: true,
        };
      }
    }
  }
  const base = findBase(id);
  if (!base) return null;
  return { ...mergeItemWithOverride(base, overrides[base.id]), baseId: base.id, isDouble: false };
}

export function makeCartKey(id, addonIds = []) {
  const sorted = [...new Set(addonIds)].sort();
  return sorted.length > 0 ? `${id}__${sorted.join(",")}` : id;
}

const DEFAULT_SETTINGS = {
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
};

export function StoreProvider({ children }) {
  /* ---------------- Theme ("dark" = Neon Night Diner | "light" = Classic Cream Diner) ---------------- */
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark-diner", theme === "dark");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0E0D0F" : "#FDF8F2");
    try {
      localStorage.setItem("tb-theme", theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const toggleTheme = useCallback(
    () => setTheme((t) => (t === "light" ? "dark" : "light")),
    []
  );

  /* ---------------- Selected Branch ---------------- */
  const [branchId, setBranchId] = useState(() => {
    try {
      const saved = localStorage.getItem("tb-branch");
      return BRANCHES.some((b) => b.id === saved) ? saved : BRANCHES[0].id;
    } catch {
      return BRANCHES[0].id;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("tb-branch", branchId);
    } catch {
      /* ignore */
    }
  }, [branchId]);

  /* ---------------- Server bootstrap ---------------- */
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [menuOverrides, setMenuOverrides] = useState({});
  const [customItems, setCustomItems] = useState([]);
  const [addons, setAddons] = useState(DEFAULT_ADDONS);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await fetchBootstrap();
      if (data?.settings) {
        setSettings((prev) => ({
          ...prev,
          ...data.settings,
          hours: { ...prev.hours, ...(data.settings.hours || {}) },
        }));
      }
      if (data?.menuOverrides) setMenuOverrides(data.menuOverrides);
      if (Array.isArray(data?.customItems)) setCustomItems(data.customItems);
      if (Array.isArray(data?.addons) && data.addons.length > 0) setAddons(data.addons);
    } catch {
      /* offline fallback to defaults */
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
    const onFocus = () => refreshBootstrap();
    window.addEventListener("focus", onFocus);
    // Keep open/closed badge, menu and settings fresh without a reload
    // (e.g. admin flips storeOpenOverride while a customer is browsing).
    const id = setInterval(refreshBootstrap, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(id);
    };
  }, [refreshBootstrap]);

  const liveMenu = useMemo(() => {
    const out = {};
    for (const [key, cat] of Object.entries(MENU)) {
      const baseMapped = cat.items.map((item) => ({
        ...mergeItemWithOverride(item, menuOverrides[item.id]),
        category: key,
      }));
      const addedForCat = customItems
        .filter((item) => item.category === key)
        .map((item) => ({
          ...mergeItemWithOverride(item, menuOverrides[item.id]),
          category: key,
          isCustom: true,
        }));
      out[key] = {
        ...cat,
        items: [...baseMapped, ...addedForCat],
      };
    }
    return out;
  }, [menuOverrides, customItems]);

  const findLiveItem = useCallback(
    (id) => findItem(id, menuOverrides, customItems),
    [menuOverrides, customItems]
  );

  /* ---------------- Tray (cart with add-ons support) ---------------- */
  const [tray, setTray] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("tb-tray") || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.map((row) => {
        const addonIds = Array.isArray(row.addonIds) ? row.addonIds : [];
        return {
          key: row.key || makeCartKey(row.id, addonIds),
          id: row.id,
          qty: Math.max(1, Number(row.qty) || 1),
          addonIds,
        };
      });
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("tb-tray", JSON.stringify(tray));
    } catch {
      /* ignore */
    }
  }, [tray]);

  const addToTray = useCallback(
    (id, qty = 1, addonIds = []) => {
      const item = findItem(id, menuOverrides, customItems);
      if (item && item.available === false) return;
      const cleanAddons = [...new Set(Array.isArray(addonIds) ? addonIds : [])];
      const key = makeCartKey(id, cleanAddons);
      setTray((t) => {
        const found = t.find((r) => r.key === key);
        if (found) return t.map((r) => (r.key === key ? { ...r, qty: r.qty + qty } : r));
        return [...t, { key, id, qty, addonIds: cleanAddons }];
      });
    },
    [menuOverrides, customItems]
  );

  const removeFromTray = useCallback((key) => {
    setTray((t) => t.filter((r) => r.key !== key && r.id !== key));
  }, []);

  const changeQty = useCallback((key, delta) => {
    setTray((t) =>
      t
        .map((r) => (r.key === key || r.id === key ? { ...r, qty: r.qty + delta } : r))
        .filter((r) => r.qty > 0)
    );
  }, []);

  const clearTray = useCallback(() => setTray([]), []);

  const trayLines = useMemo(
    () =>
      tray
        .map((r) => {
          const item = findLiveItem(r.id);
          if (!item) return null;
          const resolvedAddons = (r.addonIds || [])
            .map((aid) => addons.find((a) => a.id === aid && a.available !== false))
            .filter(Boolean);
          const addonsPrice = resolvedAddons.reduce((s, a) => s + (a.price || 0), 0);
          const unitPrice = (item.price || 0) + addonsPrice;
          return {
            ...r,
            item,
            resolvedAddons,
            addonsPrice,
            unitPrice,
            lineTotal: unitPrice * r.qty,
          };
        })
        .filter(Boolean),
    [tray, findLiveItem, addons]
  );

  const trayCount = useMemo(() => trayLines.reduce((s, r) => s + r.qty, 0), [trayLines]);
  const trayTotal = useMemo(
    () => trayLines.reduce((s, r) => s + r.lineTotal, 0),
    [trayLines]
  );

  const getItemCountInTray = useCallback(
    (baseId) =>
      trayLines
        .filter((l) => l.item.baseId === baseId || l.id === baseId)
        .reduce((s, l) => s + l.qty, 0),
    [trayLines]
  );

  /* ---------------- Customer Tracked Orders ---------------- */
  const [trackedTokens, setTrackedTokens] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("tb-my-orders") || localStorage.getItem("bg-my-orders") || "[]"
      );
    } catch {
      return [];
    }
  });
  const [trackedOrders, setTrackedOrders] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [customerLoading, setCustomerLoading] = useState(true);
  const [accountOrders, setAccountOrders] = useState([]);

  useEffect(() => {
    try {
      localStorage.setItem("tb-my-orders", JSON.stringify(trackedTokens));
    } catch {
      /* ignore */
    }
  }, [trackedTokens]);

  const addTrackedOrder = useCallback((order, trackingToken) => {
    setTrackedTokens((prev) => {
      const next = [
        { orderCode: order.orderCode, trackingToken, createdAt: order.createdAt },
        ...prev.filter((p) => p.orderCode !== order.orderCode),
      ].slice(0, 12);
      return next;
    });
    setTrackedOrders((prev) => [order, ...prev.filter((o) => o.orderCode !== order.orderCode)]);
  }, []);

  const refreshAccountOrders = useCallback(async () => {
    if (!customer) {
      setAccountOrders([]);
      return [];
    }
    try {
      const data = await customerOrdersApi();
      const orders = Array.isArray(data.orders) ? data.orders : [];
      setAccountOrders(orders);
      return orders;
    } catch {
      return [];
    }
  }, [customer]);

  const refreshCustomer = useCallback(async () => {
    try {
      const data = await customerMeApi();
      const nextCustomer = data.authenticated ? data.customer : null;
      setCustomer(nextCustomer);
      if (nextCustomer) {
        const ordersData = await customerOrdersApi().catch(() => ({ orders: [] }));
        setAccountOrders(Array.isArray(ordersData.orders) ? ordersData.orders : []);
      } else {
        setAccountOrders([]);
      }
      return nextCustomer;
    } catch {
      setCustomer(null);
      setAccountOrders([]);
      return null;
    } finally {
      setCustomerLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomer();
  }, [refreshCustomer]);

  const finishCustomerAuth = useCallback(async (data) => {
    setCustomer(data.customer || null);
    const ordersData = await customerOrdersApi().catch(() => ({ orders: [] }));
    setAccountOrders(Array.isArray(ordersData.orders) ? ordersData.orders : []);
    return data;
  }, []);

  const registerCustomer = useCallback(
    async (payload) => {
      const data = await customerRegisterApi({ ...payload, trackedOrders: trackedTokens });
      return finishCustomerAuth(data);
    },
    [finishCustomerAuth, trackedTokens]
  );

  const loginCustomer = useCallback(
    async (payload) => {
      const data = await customerLoginApi({ ...payload, trackedOrders: trackedTokens });
      return finishCustomerAuth(data);
    },
    [finishCustomerAuth, trackedTokens]
  );

  const logoutCustomer = useCallback(async () => {
    const accountCodes = new Set(accountOrders.map((order) => order.orderCode));
    await customerLogoutApi().catch(() => null);
    setCustomer(null);
    setAccountOrders([]);
    if (accountCodes.size > 0) {
      setTrackedTokens((prev) => prev.filter((entry) => !accountCodes.has(entry.orderCode)));
      setTrackedOrders((prev) => prev.filter((order) => !accountCodes.has(order.orderCode)));
    }
  }, [accountOrders]);

  const updateCustomerProfile = useCallback(async (payload) => {
    const data = await customerUpdateProfileApi(payload);
    setCustomer(data.customer || null);
    return data;
  }, []);

  const changeCustomerPassword = useCallback(async (payload) => {
    const data = await customerChangePasswordApi(payload);
    setCustomer(data.customer || null);
    return data;
  }, []);

  const refreshTrackedOrders = useCallback(async () => {
    const accountPromise = customer
      ? customerOrdersApi()
          .then((data) => (Array.isArray(data.orders) ? data.orders : []))
          .catch(() => null)
      : Promise.resolve(null);

    if (trackedTokens.length === 0) {
      setTrackedOrders([]);
    } else {
      const results = await Promise.all(
        trackedTokens.slice(0, 8).map(async (entry) => {
          try {
            const data = await fetchOrderApi(entry.orderCode, entry.trackingToken);
            return data.order;
          } catch {
            return null;
          }
        })
      );
      setTrackedOrders(results.filter(Boolean));
    }

    const nextAccountOrders = await accountPromise;
    if (nextAccountOrders) setAccountOrders(nextAccountOrders);
  }, [customer, trackedTokens]);

  useEffect(() => {
    refreshTrackedOrders();
  }, [refreshTrackedOrders]);

  const activeOrderCount = useMemo(() => {
    const byCode = new Map();
    [...accountOrders, ...trackedOrders].forEach((order) => {
      if (order?.orderCode) byCode.set(order.orderCode, order);
    });
    return [...byCode.values()].filter(
      (o) => !["completed", "cancelled"].includes(o.status)
    ).length;
  }, [accountOrders, trackedOrders]);

  useEffect(() => {
    if (activeOrderCount === 0) return;
    const id = setInterval(() => {
      refreshTrackedOrders();
    }, 20000);
    return () => clearInterval(id);
  }, [activeOrderCount, refreshTrackedOrders]);

  /* ---------------- Filters (global search across all categories when query is typed) ---------------- */
  const [category, setCategory] = useState("burgers");
  const [mood, setMood] = useState(null);
  const [query, setQuery] = useState("");

  const handleSetCategory = useCallback((nextCat) => {
    setCategory(nextCat);
    setMood(null);
  }, []);

  const filteredItems = useMemo(() => {
    const q = query.trim();
    let items = q
      ? Object.values(liveMenu).flatMap((c) => c.items)
      : liveMenu[category]?.items || [];

    if (!q && mood) {
      items = items.filter((i) => (i.moods || []).includes(mood));
    }
    if (q) {
      items = items.filter(
        (i) =>
          i.name.includes(q) ||
          (i.ingredients || []).some((ing) => ing.includes(q)) ||
          (i.note || "").includes(q)
      );
    }
    return items;
  }, [liveMenu, category, mood, query]);

  /* ---------------- Live open/closed status (Tehran clock) ---------------- */
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  const clock = useMemo(() => tehranClock(now), [now]);
  const isOpen = useMemo(() => {
    if (settings.storeOpenOverride === "open") return true;
    if (settings.storeOpenOverride === "closed") return false;
    return isWithinHours(settings.hours || BRAND.hours, clock.hour + clock.minute / 60);
  }, [settings.storeOpenOverride, settings.hours, clock]);

  /* ---------------- Sound feedback (Web Audio) ---------------- */
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return (localStorage.getItem("tb-sound") || localStorage.getItem("bg-sound")) !== "off";
    } catch {
      return true;
    }
  });

  const playSound = useCallback(
    (type = "pop") => {
      if (!soundOn && type !== "bellForce") return;
      try {
        const ctx =
          playSound._ctx ||
          (playSound._ctx = new (window.AudioContext || window.webkitAudioContext)());
        if (ctx.state === "suspended") ctx.resume();
        const t = ctx.currentTime;

        if (type === "bell" || type === "bellForce") {
          const notes = [880, 1174.66];
          notes.forEach((freq, idx) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = "triangle";
            o.connect(g);
            g.connect(ctx.destination);
            const start = t + idx * 0.14;
            o.frequency.setValueAtTime(freq, start);
            g.gain.setValueAtTime(0.001, start);
            g.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
            g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
            o.start(start);
            o.stop(start + 0.46);
          });
          return;
        }

        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        if (type === "pop") {
          o.frequency.setValueAtTime(520, t);
          o.frequency.exponentialRampToValueAtTime(880, t + 0.08);
          g.gain.setValueAtTime(0.12, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          o.start(t);
          o.stop(t + 0.15);
        } else if (type === "drop") {
          o.frequency.setValueAtTime(300, t);
          o.frequency.exponentialRampToValueAtTime(120, t + 0.16);
          g.gain.setValueAtTime(0.1, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          o.start(t);
          o.stop(t + 0.2);
        } else {
          o.frequency.setValueAtTime(660, t);
          g.gain.setValueAtTime(0.06, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
          o.start(t);
          o.stop(t + 0.11);
        }
      } catch {
        /* audio not available */
      }
    },
    [soundOn]
  );

  const toggleSound = useCallback(() => {
    setSoundOn((s) => {
      const next = !s;
      try {
        localStorage.setItem("tb-sound", next ? "on" : "off");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = {
    theme,
    toggleTheme,
    branchId,
    setBranchId,
    settings,
    menuOverrides,
    customItems,
    addons,
    liveMenu,
    refreshBootstrap,
    findLiveItem,
    tray,
    trayLines,
    trayCount,
    trayTotal,
    addToTray,
    removeFromTray,
    changeQty,
    clearTray,
    getItemCountInTray,
    trackedTokens,
    trackedOrders,
    customer,
    customerLoading,
    accountOrders,
    registerCustomer,
    loginCustomer,
    logoutCustomer,
    updateCustomerProfile,
    changeCustomerPassword,
    refreshCustomer,
    refreshAccountOrders,
    activeOrderCount,
    addTrackedOrder,
    refreshTrackedOrders,
    category,
    setCategory: handleSetCategory,
    mood,
    setMood,
    query,
    setQuery,
    filteredItems,
    isOpen,
    now,
    clock,
    soundOn,
    toggleSound,
    playSound,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
