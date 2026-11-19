import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { MENU, BRAND } from "../data/menuData.js";
import { fetchBootstrap, fetchOrderApi } from "../utils/ordersApi.js";

const StoreContext = createContext(null);

/* Business hours are always evaluated in Tehran, never on the visitor's clock. */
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

const ALL_ITEMS = Object.values(MENU).flatMap((c) => c.items);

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
          name: `${merged.name} (دبل)`,
          price: merged.doublePrice,
        };
      }
    }
  }
  const base = findBase(id);
  if (!base) return null;
  return mergeItemWithOverride(base, overrides[base.id]);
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
  hours: BRAND.hours,
};

export function StoreProvider({ children }) {
  /* ---------------- Theme ---------------- */
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("bg-theme") || "matrix";
    } catch {
      return "matrix";
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("matrix", theme === "matrix");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "matrix" ? "#0D0E11" : "#FFF9F2");
    try {
      localStorage.setItem("bg-theme", theme);
    } catch {
      /* private mode */
    }
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === "pop" ? "matrix" : "pop")), []);

  /* ---------------- Server bootstrap (menu overrides + custom items + store settings) ---------------- */
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [menuOverrides, setMenuOverrides] = useState({});
  const [customItems, setCustomItems] = useState([]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await fetchBootstrap();
      if (data?.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
      if (data?.menuOverrides) setMenuOverrides(data.menuOverrides);
      if (Array.isArray(data?.customItems)) setCustomItems(data.customItems);
    } catch {
      /* offline fallback to defaults */
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
    const onFocus = () => refreshBootstrap();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshBootstrap]);

  const liveMenu = useMemo(() => {
    const out = {};
    for (const [key, cat] of Object.entries(MENU)) {
      const baseMapped = cat.items.map((item) =>
        mergeItemWithOverride(item, menuOverrides[item.id])
      );
      const addedForCat = customItems
        .filter((item) => item.category === key)
        .map((item) => ({
          ...mergeItemWithOverride(item, menuOverrides[item.id]),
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

  /* ---------------- Tray (cart) ---------------- */
  const [tray, setTray] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("bg-tray") || "[]");
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("bg-tray", JSON.stringify(tray));
    } catch {
      /* ignore */
    }
  }, [tray]);

  const addToTray = useCallback(
    (id, qty = 1) => {
      const item = findItem(id, menuOverrides, customItems);
      if (item && item.available === false) return;
      setTray((t) => {
        const found = t.find((r) => r.id === id);
        if (found) return t.map((r) => (r.id === id ? { ...r, qty: r.qty + qty } : r));
        return [...t, { id, qty }];
      });
    },
    [menuOverrides, customItems]
  );

  const removeFromTray = useCallback((id) => {
    setTray((t) => t.filter((r) => r.id !== id));
  }, []);

  const changeQty = useCallback((id, delta) => {
    setTray((t) =>
      t
        .map((r) => (r.id === id ? { ...r, qty: r.qty + delta } : r))
        .filter((r) => r.qty > 0)
    );
  }, []);

  const clearTray = useCallback(() => setTray([]), []);

  const trayLines = useMemo(
    () =>
      tray
        .map((r) => ({ ...r, item: findLiveItem(r.id) }))
        .filter((r) => r.item),
    [tray, findLiveItem]
  );
  const trayCount = useMemo(() => trayLines.reduce((s, r) => s + r.qty, 0), [trayLines]);
  const trayTotal = useMemo(
    () => trayLines.reduce((s, r) => s + (r.item.price || 0) * r.qty, 0),
    [trayLines]
  );

  /* ---------------- Customer Tracked Orders ---------------- */
  const [trackedTokens, setTrackedTokens] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("bg-my-orders") || "[]");
    } catch {
      return [];
    }
  });
  const [trackedOrders, setTrackedOrders] = useState([]);

  useEffect(() => {
    try {
      localStorage.setItem("bg-my-orders", JSON.stringify(trackedTokens));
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

  const refreshTrackedOrders = useCallback(async () => {
    if (trackedTokens.length === 0) {
      setTrackedOrders([]);
      return;
    }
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
  }, [trackedTokens]);

  useEffect(() => {
    refreshTrackedOrders();
  }, [refreshTrackedOrders]);

  const activeOrderCount = useMemo(
    () =>
      trackedOrders.filter((o) => !["completed", "cancelled"].includes(o.status)).length,
    [trackedOrders]
  );

  useEffect(() => {
    if (activeOrderCount === 0) return;
    const id = setInterval(() => {
      refreshTrackedOrders();
    }, 20000);
    return () => clearInterval(id);
  }, [activeOrderCount, refreshTrackedOrders]);

  /* ---------------- Filters ---------------- */
  const [category, setCategory] = useState("burgers");
  const [mood, setMood] = useState(null);
  const [query, setQuery] = useState("");

  const filteredItems = useMemo(() => {
    let items = liveMenu[category]?.items || [];
    if (mood) items = items.filter((i) => (i.moods || []).includes(mood));
    if (query.trim()) {
      const q = query.trim();
      items = items.filter(
        (i) =>
          i.name.includes(q) ||
          (i.ingredients || []).some((ing) => ing.includes(q))
      );
    }
    return items;
  }, [liveMenu, category, mood, query]);

  /* ---------------- Live open/closed status (Tehran clock, ticks every minute) ---------------- */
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
      return localStorage.getItem("bg-sound") !== "off";
    } catch {
      return true;
    }
  });

  const playSound = useCallback(
    (type = "pop") => {
      if (!soundOn && type !== "bellForce") return;
      try {
        const ctx = playSound._ctx || (playSound._ctx = new (window.AudioContext || window.webkitAudioContext)());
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
        localStorage.setItem("bg-sound", next ? "on" : "off");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = {
    theme,
    toggleTheme,
    settings,
    menuOverrides,
    customItems,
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
    trackedTokens,
    trackedOrders,
    activeOrderCount,
    addTrackedOrder,
    refreshTrackedOrders,
    category,
    setCategory,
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
