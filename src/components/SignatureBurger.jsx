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
    name: "نان رومالی تازه و برشته",
    shortName: "نان رومالی بالا",
    emoji: "🥖",
    pin: { top: "19.0%", left: "63.0%" },
    desc: "نان رومالی نرم و تازه پخت روز، تست‌شده روی گریل داغ برای حفظ گرما و لطافت برگر تا آخرین لقمه.",
    tags: ["پخت روزانه", "تست‌شده روی گریل", "بافت لطیف"],
    highlight: "سبک و خوش‌عطر بدون خیس‌شدن در برابر سس و آب‌گوشت",
  },
  {
    id: "sauce-bacon",
    name: "امریکن سس و ژامبون/پپرونی ۹۰٪",
    shortName: "امریکن سس و پپرونی",
    emoji: "🥓",
    pin: { top: "37.5%", left: "36.0%" },
    desc: "امریکن سس و سس مخصوص طهرونی در کنار ورقه‌های ژامبون و پپرونی گوشت ۹۰٪ ممتاز.",
    tags: ["فرمول اختصاصی طهرونی", "گوشت ۹۰٪ ممتاز", "خوش‌عطر"],
    highlight: "تعادل فوق‌العاده میان طعم سس دست‌ساز و عطر دودی",
  },
  {
    id: "mushroom-layer",
    name: "قارچ تازه و پیاز کاراملی",
    shortName: "قارچ و پیاز کاراملی",
    emoji: "🍄",
    pin: { top: "48.5%", left: "59.0%" },
    desc: "قارچ اسلایس‌شدهٔ مزه‌دار در کنار پیاز کاراملی ملایم برای عمق‌بخشی به طعم گوشت گریل‌شده.",
    tags: ["قارچ تازه", "تفت‌داده شده", "طعم عمیق"],
    highlight: "بافت نرم و آبدار که طعم گوشت را دوچندان می‌کند",
  },
  {
    id: "cheese",
    name: "پنیر گودا و موزارلای ذوب‌شده",
    shortName: "پنیر گودا کش‌دار",
    emoji: "🧀",
    pin: { top: "59.0%", left: "37.0%" },
    desc: "ورق پنیر گودای اصیل که روی گوشت داغ و زیر حرارت گریل به‌صورت یکنواخت ذوب می‌شود.",
    tags: ["پنیر گودا اصیل", "ذوب روی گریل", "خامه‌ای و کش‌دار"],
    highlight: "لایه‌ای گرم و طلایی که همه طعم‌ها را به هم پیوند می‌دهد",
  },
  {
    id: "beef-patty",
    name: "بیف دست‌ساز ۱۵۰ گرمی گوشت گوساله",
    shortName: "بیف ۱۵۰ گرمی",
    emoji: "🥩",
    pin: { top: "69.5%", left: "61.0%" },
    desc: "۱۵۰ گرم گوشت گوساله تازهٔ دست‌ساز که هر روز آماده و روی گریل آتشین با پوسته کاراملی و مغز آبدار پخته می‌شود.",
    tags: ["۱۵۰ گرم خالص", "دست‌ساز روزانه", "گریل داغ"],
    highlight: "پوسته ترد و برشته با مغز کاملاً آبدار و خوش‌طعم",
  },
  {
    id: "veggies",
    name: "سبزیجات تازه و ترد",
    shortName: "سبزیجات تازه",
    emoji: "🥬",
    pin: { top: "78.0%", left: "36.0%" },
    desc: "کاهو تازه و ترد، گوجه و خیارشور برای ایجاد طراوت و تعادل در کنار گوشت و پنیر.",
    tags: ["کاهو ترد", "خرید روزانه", "تازه و باطراوت"],
    highlight: "خنکی و تردی دلنشین در هر گاز",
  },
  {
    id: "bun-bottom",
    name: "نان رومالی زیرین",
    shortName: "نان رومالی پایین",
    emoji: "🍞",
    pin: { top: "90.5%", left: "50.0%" },
    desc: "پایه مستحکم نان رومالی که با تست ملایم، ساختار برگر را تا آخرین لقمه حفظ می‌کند.",
    tags: ["تست ملایم", "پایه مقاوم", "حفظ بافت برگر"],
    highlight: "تکیه‌گاه استوار سس‌ها و عصاره گرم گوشت",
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
  const dark = theme === "dark";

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
  const [webpSrc, setWebpSrc] = useState("/anatomy-burger-explode.webp");
  const webpBlobRef = useRef(null);

  const chipsContainerRef = useRef(null);
  const chipsDidMountRef = useRef(false);
  const autoScanTimer = useRef(null);
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const settleTimersRef = useRef([]);

  const activeLayer = BURGER_LAYERS[activeIdx];
  const signatureItem = findLiveItem("tehrooni");
  const signaturePrice = signatureItem?.price || 497000;
  const signatureUnavailable = signatureItem?.available === false;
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

  // Preload the explosion asset well before the section scrolls into view,
  // so slow connections don't miss the animation window.
  useEffect(() => {
    if (reducedMotion) return;
    const t = setTimeout(() => {
      if (useWebpFallback) {
        // Fetch the animated WebP once and keep it as a blob, so every
        // play/replay starts instantly from memory with a fresh object URL
        // (a plain URL would either reuse a finished animation timeline or
        // need a network reload that can miss the animation window).
        fetch("/anatomy-burger-explode.webp")
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("fetch failed"))))
          .then((blob) => {
            webpBlobRef.current = blob;
            setWebpSrc(URL.createObjectURL(blob));
          })
          .catch(() => {
            const img = new Image();
            img.src = "/anatomy-burger-explode.webp";
          });
      } else {
        const vid = document.createElement("video");
        vid.preload = "auto";
        vid.muted = true;
        vid.src = "/anatomy-burger-explode.webm";
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [reducedMotion, useWebpFallback]);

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
        const safety = setTimeout(finishExplosion, EXPLODE_DURATION_MS + 8000);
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

    const safety = setTimeout(finishExplosion, EXPLODE_DURATION_MS + 2500);
    settleTimersRef.current.push(safety);
    return clearSettleTimers;
  }, [animPhase, playNonce, useWebpFallback, webpReady, finishExplosion, clearSettleTimers]);

  const startExplosion = useCallback(() => {
    if (reducedMotion) return;
    clearSettleTimers();
    setWebpReady(false);
    if (webpBlobRef.current) {
      setWebpSrc(URL.createObjectURL(webpBlobRef.current));
    }
    setPlayNonce((n) => n + 1);
    setAnimPhase("playing");
  }, [reducedMotion, clearSettleTimers]);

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
        if (!reducedMotion) startExplosion();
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

  const handleNext = () => selectLayer((activeIdx + 1) % BURGER_LAYERS.length);
  const handlePrev = () => selectLayer((activeIdx - 1 + BURGER_LAYERS.length) % BURGER_LAYERS.length);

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
    if (signatureUnavailable) return;
    addToTray("tehrooni");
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
              راز طعم <span className="hl hl-ink">برگر طهرونی</span> چیه؟
            </>
          }
          sub="روی هر لایه بزن تا ترکیب بیف ۱۵۰ گرمی دست‌ساز، سس اختصاصی و نان رومالی رو کشف کنی"
        />

        <div className="pop-card p-4 sm:p-8 lg:p-10 relative overflow-hidden backdrop-blur-md">
          {/* Top Control Bar */}
          <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--red)] animate-pulse" />
              <span className="text-xs sm:text-sm font-extrabold t-ink">
                کالبدشکافی تعاملی برگر طهرونی
              </span>
              <span className="hidden sm:inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--red)]/15 text-[var(--red)] border border-[var(--red)]/30">
                {faNum(BURGER_LAYERS.length)} لایه
              </span>
            </div>

            <div className="flex items-center gap-2">
              {!reducedMotion && (
                <button
                  type="button"
                  onClick={handleReplay}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black transition-all border bg-[var(--card)] text-[var(--ink-soft)] border-[var(--line)] hover:border-[var(--red)]/40 hover:text-[var(--ink)]"
                  title="پخش مجدد انفجار لایه‌ها"
                >
                  <RotateCcw size={13} className={animPhase === "playing" ? "animate-spin" : ""} />
                  <span className="hidden sm:inline">پخش انفجار</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleAutoScan}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all border ${
                  autoScan
                    ? "bg-[var(--red)] text-white border-[var(--red)]"
                    : "bg-[var(--card)] text-[var(--ink-soft)] border-[var(--line)] hover:border-[var(--red)]/40 hover:text-[var(--ink)]"
                }`}
              >
                {autoScan ? <Pause size={14} /> : <Play size={14} />}
                <span>{autoScan ? "توقف اسکن" : "اسکن خودکار"}</span>
              </button>
            </div>
          </div>

          {/* Horizontal Layer Chips */}
          <div
            ref={chipsContainerRef}
            className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 no-scrollbar snap-x overscroll-x-contain"
          >
            {BURGER_LAYERS.map((layer, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => selectLayer(idx)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold shrink-0 snap-center transition-all border select-none ${
                    isSelected
                      ? "bg-[var(--red)] text-white border-[var(--red)] scale-[1.03]"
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

          {/* Main Stage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            <div className="lg:col-span-6 flex flex-col items-center justify-center relative">
              <div
                ref={stageRef}
                className="relative w-full max-w-[350px] sm:max-w-[430px] aspect-[736/640] mx-auto select-none"
              >
                <span
                  className="absolute inset-[10%] rounded-full -z-10 filter blur-3xl opacity-60 pointer-events-none transition-all duration-700"
                  style={{
                    background: dark
                      ? "radial-gradient(circle, rgba(244,31,46,0.34) 0%, transparent 70%)"
                      : "radial-gradient(circle, rgba(217,27,43,0.2) 0%, transparent 70%)",
                  }}
                  aria-hidden="true"
                />

                {/* Scan line */}
                <div
                  className={`absolute inset-x-3 h-px pointer-events-none z-20 transition-all duration-300 ease-out ${
                    showPins ? "opacity-100" : "opacity-0"
                  }`}
                  style={{
                    top: activeLayer.pin.top,
                    background:
                      "linear-gradient(90deg, transparent 0%, rgba(244,31,46,0.6) 50%, transparent 100%)",
                  }}
                >
                  <span className="absolute right-0 -top-2 text-[9px] sm:text-[10px] font-bold px-1.5 py-[1px] rounded bg-[var(--red)]/90 text-white shadow-sm">
                    {activeLayer.emoji} {activeLayer.shortName}
                  </span>
                </div>

                <img
                  src="/anatomy-burger.webp"
                  loading="lazy" decoding="async"
                  alt="کالبدشکافی برگر طهرونی"
                  width="736"
                  height="640"
                  className={`w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] relative z-10 transition-opacity duration-300 ease-out ${
                    showPins ? "opacity-100" : "opacity-0"
                  }`}
                  draggable={false}
                />

                {!reducedMotion && animPhase !== "settled" && (
                  useWebpFallback ? (
                    <>
                      <img
                        src="/anatomy-burger-assembled.webp"
                        loading="lazy" decoding="async"
                        alt=""
                        aria-hidden="true"
                        width="736"
                        height="640"
                        className={`absolute inset-0 w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] z-10 pointer-events-none transition-opacity duration-300 ease-out ${
                          animPhase === "idle" || (animPhase === "playing" && !webpReady)
                            ? "opacity-100"
                            : "opacity-0"
                        }`}
                        draggable={false}
                      />
                      {animPhase !== "idle" && (
                        <img
                          key={`webp-explode-${playNonce}`}
                          src={webpSrc}
                          loading="eager" fetchPriority="high" decoding="async"
                          alt="انیمیشن کالبدشکافی برگر"
                          width="736"
                          height="640"
                          onLoad={() => setWebpReady(true)}
                          onError={() => {
                            if (webpSrc.startsWith("blob:")) {
                              setWebpSrc(`/anatomy-burger-explode.webp?r=${playNonce}`);
                            } else {
                              finishExplosion();
                            }
                          }}
                          className={`absolute inset-0 w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] z-10 pointer-events-none transition-opacity duration-300 ease-out ${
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
                      className={`absolute inset-0 w-full h-full object-contain filter drop-shadow-[0_16px_28px_rgba(0,0,0,0.35)] z-10 pointer-events-none transition-opacity duration-300 ease-out ${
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
                      type="button"
                      onClick={() => selectLayer(idx)}
                      style={{ top: layer.pin.top, left: layer.pin.left }}
                      className={`absolute z-30 -translate-x-1/2 -translate-y-1/2 p-1.5 group focus:outline-none transition-all duration-300 ${
                        showPins
                          ? isSelected
                            ? "opacity-100 scale-110 z-40"
                            : "opacity-90 hover:opacity-100 scale-100 hover:scale-110"
                          : "opacity-0 scale-75 pointer-events-none"
                      }`}
                      aria-label={layer.name}
                      tabIndex={showPins ? 0 : -1}
                    >
                      <span className="relative block">
                        {isSelected && (
                          <span
                            className="absolute -inset-2 rounded-full bg-[var(--red)]/25 animate-ping"
                            style={{ animationDuration: "1.6s" }}
                          />
                        )}
                        {/* Brand stamp pin: dashed outer ring like the bun stamp,
                            dark glass disc, cream numeral; selected fills red. */}
                        <span
                          className={`relative block rounded-full border border-dashed p-[2.5px] transition-all duration-300 ${
                            isSelected
                              ? "border-[#ffd9a8]/90 rotate-[-8deg]"
                              : "border-[var(--red)]/45 group-hover:border-[var(--red)]/80"
                          }`}
                        >
                          <span
                            className={`w-[19px] h-[19px] sm:w-[21px] sm:h-[21px] rounded-full flex items-center justify-center font-black text-[10px] sm:text-[11px] leading-none transition-all duration-300 ${
                              isSelected
                                ? "bg-gradient-to-b from-[#ff3547] to-[#c40f1e] text-white shadow-[0_0_14px_rgba(244,31,46,0.75),inset_0_1px_0_rgba(255,255,255,0.35)]"
                                : "bg-[#180d10]/75 text-[#ffe9d6] shadow-[inset_0_0_0_1px_rgba(255,233,214,0.22),0_2px_8px_rgba(0,0,0,0.45)] backdrop-blur-md group-hover:bg-[#2a1216]/85"
                            }`}
                          >
                            {faNum(idx + 1)}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-3 text-[11px] font-bold t-soft flex items-center gap-1.5 text-center">
                <Scan size={14} className="t-red" />
                <span>روی شماره‌های برگر یا نوار لایه‌ها ضربه بزنید</span>
              </p>
            </div>

            {/* Layer Detail Inspector */}
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div className="bg-[var(--bg-2)]/80 border border-[var(--line)] rounded-2xl p-5 sm:p-7 relative">
                <div className="flex items-center justify-between gap-3 mb-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl p-2 rounded-xl bg-[var(--red)]/10 border border-[var(--red)]/20">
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

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="w-8 h-8 rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center t-ink hover:border-[var(--red)] transition-colors"
                      aria-label="قبلی"
                    >
                      <ChevronRight size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="w-8 h-8 rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center t-ink hover:border-[var(--red)] transition-colors"
                      aria-label="بعدی"
                    >
                      <ChevronLeft size={16} />
                    </button>
                  </div>
                </div>

                <p className="t-soft text-xs sm:text-sm leading-6 sm:leading-7 mt-3">
                  {activeLayer.desc}
                </p>

                <div className="mt-4 p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs font-bold t-ink flex items-start gap-2">
                  <Flame size={16} className="t-red shrink-0 mt-0.5" />
                  <span>{activeLayer.highlight}</span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {activeLayer.tags.map((tag, tIdx) => (
                    <span
                      key={tIdx}
                      className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] t-ink"
                    >
                      ✓ {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5 p-4 rounded-2xl border border-[var(--line)] bg-[var(--bg-2)]/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-center sm:text-right">
                  <span className="text-[11px] font-bold t-soft block">
                    پرفروش و امضای طهرونی برگر
                  </span>
                  <div className="flex items-center justify-center sm:justify-start gap-2 mt-0.5">
                    <span className="text-sm font-black t-ink">برگر طهرونی</span>
                    <span className="text-xs font-black t-red px-2 py-0.5 rounded-full bg-[var(--red)]/15 font-menu">
                      {priceLabel(signaturePrice)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddBurger}
                  disabled={added || signatureUnavailable}
                  className={`btn-primary w-full sm:w-auto rounded-xl px-5 py-3 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                    added
                      ? "bg-green-600 scale-95"
                      : signatureUnavailable
                      ? "opacity-45 cursor-not-allowed grayscale"
                      : ""
                  }`}
                >
                  {signatureUnavailable ? (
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
