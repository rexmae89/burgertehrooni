import { useState, useEffect, useRef, useCallback } from "react";
import {
  Flame,
  ChevronRight,
  ChevronLeft,
  Play,
  Pause,
  RotateCcw,
  Check,
  ShoppingBag,
  Scan,
} from "lucide-react";
import { faNum, priceLabel } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import SectionTitle from "./SectionTitle.jsx";

const BURGER_LAYERS = [
  {
    id: "bun-top",
    name: "نان بریوش کنجدی با مهر گایز",
    shortName: "نان بریوش بالا",
    emoji: "🥖",
    pin: { top: "13.5%", left: "62.0%" },
    desc: "نان بریوش تازه و لطیف با پخت روزانه، تست‌شده روی تابه با کره حیوانی و مهر سوخته اختصاصی گایز همراه با کنجد بوداده.",
    tags: ["پخت روزانه", "کره محلی", "بافت پنبه‌ای"],
    highlight: "سبک و نرم با جذب عالی آب‌گوشت بدون خیس‌شدن",
  },
  {
    id: "sauce-bacon",
    name: "سس مخفی گایز و بیکن گوساله",
    shortName: "سس گایز و بیکن",
    emoji: "🥓",
    pin: { top: "35.5%", left: "34.0%" },
    desc: "سس دست‌ساز اختصاصی با پایه مایونز دودی و پاپریکای اسپانیایی در کنار ورقه‌های بیکن گوساله ترد و فلفل هالوپینو تفت‌داده.",
    tags: ["فرمول مخفی", "بیکن ۵۰ گرم", "اسموکی و معطر"],
    highlight: "تعادل فوق‌العاده میان تندی ملایم و چربی اسموکی",
  },
  {
    id: "pulled-beef",
    name: "پلدبیف دودی و پیاز کاراملی",
    shortName: "پلدبیف دودی",
    emoji: "🍖",
    pin: { top: "47.0%", left: "62.0%" },
    desc: "۵۰ گرم گوشت ریش‌ریش گوساله که به مدت ۸ ساعت روی دود ملایم چوب گردو پخته شده، ترکیب‌شده با پیاز کاراملی شیرین و نرم.",
    tags: ["۸ ساعت اسموک", "چوب طبیعی گردو", "پیاز کاراملی"],
    highlight: "بافت آبدار و فیبرهای لطیف گوشت غرق در طعم دود",
  },
  {
    id: "cheese",
    name: "پنیر موزارلا و چدار ذوب‌شده",
    shortName: "دوبل پنیر کش‌دار",
    emoji: "🧀",
    pin: { top: "56.5%", left: "38.0%" },
    desc: "روکش دولایه از پنیر چدار زرد طبیعی و موزارلای کش‌دار که زیر سرپوش بخار گریل روی گوشت داغ ذوب و کاراملی شده است.",
    tags: ["موزارلا + چدار", "ذوب بخارپز", "کشسانی بالا"],
    highlight: "پوشش یکنواخت و ایجاد لایه محافظ میان طعم‌ها",
  },
  {
    id: "beef-patty",
    name: "بیف دست‌ساز ۱۵۰ گرمی شعله‌پز",
    shortName: "بیف ۱۵۰ گرمی",
    emoji: "🥩",
    pin: { top: "66.5%", left: "61.5%" },
    desc: "۱۵۰ گرم گوشت گوساله تازه کشتار روز با درصد چربی حساب‌شده ۲۰٪، بدون هیچ افزودنی یا سویا، گریل‌شده روی زغال آتشین.",
    tags: ["۱۵۰ گرم خالص", "گریل شعله مستقیم", "بدون افزودنی"],
    highlight: "پوسته ترد کاراملی (Maillard) با مغز آبدار و صورتی",
  },
  {
    id: "veggies",
    name: "رلیش خیارشور و کاهو تازه",
    shortName: "رلیش و سبزیجات",
    emoji: "🥬",
    pin: { top: "78.5%", left: "35.0%" },
    desc: "خیارشور خانگی ساطوری به سبک رلیش کلاسیک همراه کاهو پیچ خنک و ترد و گوجه‌فرنگی سفت اسلایس‌شده برای تعادل طعم چربی.",
    tags: ["کاهو پیچ کریسپی", "رلیش دست‌ساز", "تازه و باطراوت"],
    highlight: "صدای ترد شکستن کاهو و تیزی دلنشین سرکه خیارشور",
  },
  {
    id: "bun-bottom",
    name: "نان بریوش کره‌ای زیرین",
    shortName: "نان بریوش پایین",
    emoji: "🍞",
    pin: { top: "89.5%", left: "50.0%" },
    desc: "پایه مقاوم و ضخیم نان بریوش، گریل‌شده با لایه نازکی از کره ذوب‌شده تا ساختار برگر تا آخرین لقمه مستحکم و گرم بماند.",
    tags: ["برشته با کره", "پایه مقاوم", "حفظ بافت برگر"],
    highlight: "تکیه‌گاه استوار سس‌ها و عصاره غلیظ گوشت و پنیر",
  },
];

const EXPLODE_DURATION_MS = 2670;
const AUTO_SCAN_INTERVAL_MS = 1200;

function detectVp9AlphaSupport() {
  if (typeof document === "undefined" || typeof navigator === "undefined") return true;
  const ua = navigator.userAgent || "";
  const isIosOrSafari =
    /(iPhone|iPad|iPod)/i.test(ua) ||
    (/AppleWebKit/i.test(ua) && !/(Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR|Android)/i.test(ua));
  if (isIosOrSafari) return false;
  const probe = document.createElement("video");
  return typeof probe.canPlayType === "function" && probe.canPlayType('video/webm; codecs="vp9"') !== "";
}

export default function SignatureBurger() {
  const { playSound, addToTray, theme, findLiveItem } = useStore();
  const matrix = theme === "matrix";

  const [activeIdx, setActiveIdx] = useState(0);
  const [autoScan, setAutoScan] = useState(false);
  const [added, setAdded] = useState(false);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const [useWebpFallback, setUseWebpFallback] = useState(() => !detectVp9AlphaSupport());
  const [inView, setInView] = useState(false);
  const [animPhase, setAnimPhase] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "settled"
      : "idle"
  );
  const [playNonce, setPlayNonce] = useState(0);
  const [webpReady, setWebpReady] = useState(false);

  const chipsContainerRef = useRef(null);
  const chipsDidMountRef = useRef(false);
  const autoScanTimer = useRef(null);
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const settleTimersRef = useRef([]);

  const activeLayer = BURGER_LAYERS[activeIdx];
  const guysItem = findLiveItem("guys");
  const guysPrice = guysItem?.price || 1015000;
  const guysUnavailable = guysItem?.available === false;
  const showPins = animPhase === "crossfading" || animPhase === "settled";

  const clearSettleTimers = useCallback(() => {
    settleTimersRef.current.forEach((id) => clearTimeout(id));
    settleTimersRef.current = [];
  }, []);

  const finishExplosion = useCallback(() => {
    clearSettleTimers();
    setAnimPhase("crossfading");
    const raf =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => setAnimPhase("settled"))
        : setTimeout(() => setAnimPhase("settled"), 16);
    if (typeof cancelAnimationFrame === "function" && typeof raf === "number") {
      const t = setTimeout(() => setAnimPhase("settled"), 40);
      settleTimersRef.current.push(t);
    }
  }, [clearSettleTimers]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => {
      setReducedMotion(e.matches);
      if (e.matches) {
        clearSettleTimers();
        setAnimPhase("settled");
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [clearSettleTimers]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || reducedMotion) return;
    if (animPhase === "idle") {
      setAnimPhase("playing");
    }
  }, [inView, reducedMotion, animPhase]);

  useEffect(() => {
    if (animPhase !== "playing") return;
    clearSettleTimers();

    if (useWebpFallback) {
      if (webpReady) {
        const t = setTimeout(finishExplosion, EXPLODE_DURATION_MS);
        settleTimersRef.current.push(t);
      } else {
        const safety = setTimeout(finishExplosion, EXPLODE_DURATION_MS + 1800);
        settleTimersRef.current.push(safety);
      }
      return clearSettleTimers;
    }

    const vid = videoRef.current;
    if (vid) {
      try {
        vid.currentTime = 0;
        const p = vid.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            setWebpReady(false);
            setUseWebpFallback(true);
          });
        }
      } catch {
        setWebpReady(false);
        setUseWebpFallback(true);
      }
    }

    const safety = setTimeout(finishExplosion, EXPLODE_DURATION_MS + 900);
    settleTimersRef.current.push(safety);
    return clearSettleTimers;
  }, [animPhase, playNonce, useWebpFallback, webpReady, finishExplosion, clearSettleTimers]);

  const startExplosion = useCallback(() => {
    if (reducedMotion) return;
    clearSettleTimers();
    setWebpReady(false);
    setPlayNonce((n) => n + 1);
    setAnimPhase("playing");
  }, [reducedMotion, clearSettleTimers]);

  // Auto-scan cycle: starts from layer 1, steps faster, and replays the explosion after layer 7
  useEffect(() => {
    if (autoScanTimer.current) {
      clearTimeout(autoScanTimer.current);
      autoScanTimer.current = null;
    }
    if (!autoScan || animPhase !== "settled") return;

    autoScanTimer.current = setTimeout(() => {
      playSound("pop");
      if (activeIdx >= BURGER_LAYERS.length - 1) {
        setActiveIdx(0);
        if (!reducedMotion) {
          startExplosion();
        }
      } else {
        setActiveIdx((prev) => prev + 1);
      }
    }, AUTO_SCAN_INTERVAL_MS);

    return () => {
      if (autoScanTimer.current) {
        clearTimeout(autoScanTimer.current);
        autoScanTimer.current = null;
      }
    };
  }, [autoScan, activeIdx, animPhase, reducedMotion, playSound, startExplosion]);

  // Scroll active chip horizontally inside the chip strip only (never scroll the page vertically)
  useEffect(() => {
    const container = chipsContainerRef.current;
    const activeChip = container?.children[activeIdx];
    if (!container || !activeChip) return;

    const cRect = container.getBoundingClientRect();
    const aRect = activeChip.getBoundingClientRect();
    const delta = aRect.left + aRect.width / 2 - (cRect.left + cRect.width / 2);

    if (Math.abs(delta) > 1) {
      const behavior = chipsDidMountRef.current ? "smooth" : "auto";
      if (typeof container.scrollBy === "function") {
        container.scrollBy({ left: delta, behavior });
      } else {
        container.scrollLeft += delta;
      }
    }
    chipsDidMountRef.current = true;
  }, [activeIdx]);

  const selectLayer = (index) => {
    setActiveIdx(index);
    playSound("pop");
  };

  const handleNext = () => {
    selectLayer((activeIdx + 1) % BURGER_LAYERS.length);
  };

  const handlePrev = () => {
    selectLayer((activeIdx - 1 + BURGER_LAYERS.length) % BURGER_LAYERS.length);
  };

  const handleReplay = () => {
    if (reducedMotion) return;
    playSound("pop");
    startExplosion();
  };

  const handleToggleAutoScan = () => {
    playSound("pop");
    if (!autoScan) {
      setActiveIdx(0);
      setAutoScan(true);
    } else {
      setAutoScan(false);
    }
  };

  const handleAddBurger = () => {
    if (guysUnavailable) return;
    addToTray("guys");
    playSound("pop");
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  };

  return (
    <section id="signature" className="py-12 sm:py-16 px-4 relative overflow-hidden">
      <div className="max-w-5xl mx-auto">
        <SectionTitle
          kicker="آناتومی تخصصی • کالبدشکافی ۷ لایه"
          title={
            <>
              راز طعم <span className="hl hl-ink">گایز برگر</span> چیه؟
            </>
          }
          sub="روی لایه‌ها بزن تا ترکیب گوشت، سس دست‌ساز و پخت روی آتش رو کشف کنی"
        />

        <div className="pop-card p-4 sm:p-8 lg:p-10 relative overflow-hidden backdrop-blur-md">
          {/* Top Control Bar: Mobile Friendly */}
          <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--red)] animate-pulse shadow-[0_0_8px_var(--red)]" />
              <span className="text-xs sm:text-sm font-extrabold t-ink">
                کالبدشکافی تعاملی امضای گایز
              </span>
              <span className="hidden sm:inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--red)]/15 text-[var(--red)] border border-[var(--red)]/30">
                {BURGER_LAYERS.length} لایه حرفه‌ای
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!reducedMotion && (
                <button
                  onClick={handleReplay}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black transition-all border bg-[var(--card)] text-[var(--ink-soft)] border-[var(--line)] hover:border-[var(--red)]/40 hover:text-[var(--ink)]"
                  title="پخش مجدد انفجار لایه‌ها"
                >
                  <RotateCcw size={13} className={animPhase === "playing" ? "animate-spin" : ""} />
                  <span className="hidden sm:inline">پخش انفجار</span>
                </button>
              )}

              {/* Auto scan toggle */}
              <button
                onClick={handleToggleAutoScan}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all border ${
                  autoScan
                    ? "bg-[var(--red)] text-white border-[var(--red)] shadow-[0_0_12px_rgba(255,42,59,0.4)]"
                    : "bg-[var(--card)] text-[var(--ink-soft)] border-[var(--line)] hover:border-[var(--red)]/40 hover:text-[var(--ink)]"
                }`}
                title={autoScan ? "توقف اسکن خودکار" : "شروع اسکن خودکار"}
              >
                {autoScan ? <Pause size={14} /> : <Play size={14} />}
                <span>{autoScan ? "توقف اسکن" : "اسکن خودکار"}</span>
              </button>
            </div>
          </div>

          {/* Horizontal Layer Chips - Mobile First */}
          <div
            ref={chipsContainerRef}
            className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none no-scrollbar snap-x overscroll-x-contain"
            style={{ scrollbarWidth: "none" }}
          >
            {BURGER_LAYERS.map((layer, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={layer.id}
                  onClick={() => selectLayer(idx)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold shrink-0 snap-center transition-all border select-none ${
                    isSelected
                      ? "bg-[var(--red)] text-white border-[var(--red)] shadow-[0_0_14px_rgba(255,42,59,0.35)] scale-[1.03]"
                      : "bg-[var(--card)] text-[var(--ink-soft)] border-[var(--line)] hover:text-[var(--ink)] hover:border-[var(--red)]/40"
                  }`}
                >
                  <span className="text-sm">{layer.emoji}</span>
                  <span>{layer.shortName}</span>
                  <span
                    className={`text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-black ${
                      isSelected ? "bg-white/20 text-white" : "bg-[var(--line)] text-[var(--ink)]"
                    }`}
                  >
                    {faNum(idx + 1)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Main Stage: Burger with interactive Hotspots + Layer Detail Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* Visual Column: Real Burger with Scanner Pins */}
            <div className="lg:col-span-6 flex flex-col items-center justify-center relative">
              <div
                ref={stageRef}
                className="relative w-full max-w-[350px] sm:max-w-[430px] aspect-[736/640] mx-auto select-none"
              >
                {/* Glow & Backdrop */}
                <span
                  className="absolute inset-[10%] rounded-full -z-10 filter blur-3xl opacity-60 pointer-events-none transition-all duration-700"
                  style={{
                    background: matrix
                      ? "radial-gradient(circle, rgba(255,42,59,0.35) 0%, transparent 70%)"
                      : "radial-gradient(circle, rgba(229,25,45,0.22) 0%, transparent 70%)",
                  }}
                  aria-hidden="true"
                />

                {/* Laser scan line targeting the active layer */}
                <div
                  className={`absolute inset-x-3 h-px pointer-events-none z-20 transition-all duration-300 ease-out ${
                    showPins ? "opacity-100" : "opacity-0"
                  }`}
                  style={{
                    top: activeLayer.pin.top,
                    background:
                      "linear-gradient(90deg, transparent 0%, rgba(255,42,59,0.6) 50%, transparent 100%)",
                    boxShadow: "0 0 8px rgba(255,42,59,0.5)",
                  }}
                >
                  <span className="absolute right-0 -top-2 text-[9px] sm:text-[10px] font-bold px-1.5 py-[1px] rounded bg-[var(--red)]/90 text-white shadow-sm">
                    {activeLayer.emoji} {activeLayer.shortName}
                  </span>
                </div>

                {/* Settled High-Res Transparent Hero Image */}
                <img
                  src="/anatomy-burger.webp"
                  alt="کالبدشکافی گایز برگر"
                  width="736"
                  height="640"
                  className={`w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] relative z-10 ${
                    showPins ? "opacity-100" : "opacity-0"
                  }`}
                  draggable={false}
                />

                {/* Dual-Browser Transparent Explosion Overlay */}
                {!reducedMotion && animPhase !== "settled" && (
                  useWebpFallback ? (
                    <>
                      <img
                        src="/anatomy-burger-assembled.webp"
                        alt=""
                        aria-hidden="true"
                        width="736"
                        height="640"
                        className={`absolute inset-0 w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] z-10 pointer-events-none ${
                          animPhase === "idle" || (animPhase === "playing" && !webpReady)
                            ? "opacity-100"
                            : "opacity-0"
                        }`}
                        draggable={false}
                      />
                      {animPhase !== "idle" && (
                        <img
                          key={`webp-explode-${playNonce}`}
                          src={`/anatomy-burger-explode.webp${playNonce ? `?r=${playNonce}` : ""}`}
                          alt="انیمیشن کالبدشکافی گایز برگر"
                          width="736"
                          height="640"
                          onLoad={() => setWebpReady(true)}
                          onError={finishExplosion}
                          className={`absolute inset-0 w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] z-10 pointer-events-none ${
                            animPhase === "crossfading" || !webpReady ? "opacity-0" : "opacity-100"
                          }`}
                          draggable={false}
                        />
                      )}
                    </>
                  ) : (
                    <video
                      ref={videoRef}
                      key={`webm-explode-${playNonce}`}
                      src="/anatomy-burger-explode.webm"
                      poster="/anatomy-burger-assembled.webp"
                      width="736"
                      height="640"
                      muted
                      playsInline
                      preload="auto"
                      onEnded={finishExplosion}
                      onError={() => {
                        setWebpReady(false);
                        setUseWebpFallback(true);
                      }}
                      className={`absolute inset-0 w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] z-10 pointer-events-none ${
                        animPhase === "crossfading" ? "opacity-0" : "opacity-100"
                      }`}
                    />
                  )
                )}

                {/* Hotspot Pins */}
                {BURGER_LAYERS.map((layer, idx) => {
                  const isSelected = idx === activeIdx;
                  return (
                    <button
                      key={layer.id}
                      onClick={() => selectLayer(idx)}
                      style={{ top: layer.pin.top, left: layer.pin.left }}
                      className={`absolute z-30 -translate-x-1/2 -translate-y-1/2 p-1.5 group focus:outline-none transition-all duration-300 ${
                        showPins
                          ? isSelected
                            ? "opacity-100 scale-115 z-40"
                            : "opacity-80 hover:opacity-100 scale-100 hover:scale-110"
                          : "opacity-0 scale-75 pointer-events-none"
                      }`}
                      aria-label={layer.name}
                      tabIndex={showPins ? 0 : -1}
                    >
                      <span className="relative block">
                        {/* Outer pulse wave for selected */}
                        {isSelected && (
                          <span className="absolute -inset-1.5 rounded-full bg-[var(--red)]/30 animate-ping" />
                        )}

                        {/* Pin button */}
                        <span
                          className={`relative w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full flex items-center justify-center font-extrabold text-[9px] sm:text-[10px] leading-none border-[1.5px] transition-all ${
                            isSelected
                              ? "bg-[var(--red)] text-white border-white shadow-[0_0_10px_#ff2a3b]"
                              : "bg-[var(--card)]/90 text-[var(--ink)] border-[var(--red)]/55 shadow-sm backdrop-blur-md"
                          }`}
                        >
                          {faNum(idx + 1)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Mobile Tip */}
              <p className="mt-3 text-[11px] font-bold t-soft flex items-center gap-1.5 text-center">
                <Scan size={14} className="t-red" />
                <span>روی شماره‌های برگر یا نوار لایه‌ها ضربه بزنید</span>
              </p>
            </div>

            {/* Layer Detail Inspector Column */}
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div className="bg-[var(--card)]/90 border border-[var(--line)] rounded-2xl p-5 sm:p-7 shadow-lg relative backdrop-blur-md transition-all duration-300">
                {/* Layer header info */}
                <div className="flex items-center justify-between gap-3 mb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl p-2 rounded-xl bg-[var(--red)]/10 border border-[var(--red)]/20 shadow-sm">
                      {activeLayer.emoji}
                    </span>
                    <div>
                      <span className="text-[11px] font-black t-red block">
                        لایه {faNum(activeIdx + 1)} از {faNum(BURGER_LAYERS.length)}
                      </span>
                      <h3 className="text-lg sm:text-xl font-black t-ink leading-tight">
                        {activeLayer.name}
                      </h3>
                    </div>
                  </div>

                  {/* Quick prev / next buttons for thumb ergonomics */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={handlePrev}
                      className="w-8 h-8 rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center t-ink hover:border-[var(--red)] transition-colors"
                      title="لایه قبلی"
                      aria-label="قبلی"
                    >
                      <ChevronRight size={16} />
                    </button>
                    <button
                      onClick={handleNext}
                      className="w-8 h-8 rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center t-ink hover:border-[var(--red)] transition-colors"
                      title="لایه بعدی"
                      aria-label="بعدی"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </div>
                </div>

                {/* Description */}
                <p className="t-soft text-xs sm:text-sm leading-6 sm:leading-7 mt-3">
                  {activeLayer.desc}
                </p>

                {/* Highlight callout box */}
                <div className="mt-4 p-3 rounded-xl bg-[var(--bg-2)]/80 border border-[var(--line)] text-xs font-bold t-ink flex items-start gap-2">
                  <Flame size={16} className="t-red shrink-0 mt-0.5" />
                  <span>{activeLayer.highlight}</span>
                </div>

                {/* Tags row */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {activeLayer.tags.map((tag, tIdx) => (
                    <span
                      key={tIdx}
                      className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] t-ink shadow-xs"
                    >
                      ✓ {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bottom Quick Order Box */}
              <div className="mt-5 p-4 rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-2)]/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-center sm:text-right">
                  <span className="text-[11px] font-bold t-soft block">
                    آماده تست این شاهکار هستید؟
                  </span>
                  <div className="flex items-center justify-center sm:justify-start gap-2">
                    <span className="text-sm font-black t-ink">گایز برگر امضادار</span>
                    <span className="text-xs font-black t-red px-2 py-0.5 rounded-full bg-[var(--red)]/15">
                      {priceLabel(guysPrice)}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleAddBurger}
                  disabled={added || guysUnavailable}
                  className={`btn-primary w-full sm:w-auto rounded-xl px-5 py-3 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
                    added ? "bg-green-600 scale-95" : guysUnavailable ? "opacity-45 cursor-not-allowed grayscale" : ""
                  }`}
                >
                  {guysUnavailable ? (
                    <span>فعلاً ناموجود</span>
                  ) : added ? (
                    <>
                      <Check size={17} />
                      <span>به سینی اضافه شد!</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag size={17} />
                      <span>افزودن به سینی سفارش</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
