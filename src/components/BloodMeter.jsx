import { useMemo, useState } from "react";
import { ShoppingBag, SlidersHorizontal, Flame } from "lucide-react";
import confetti from "canvas-confetti";
import { BLOOD_LEVELS, faNum, priceLabel } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import ItemArt from "./ItemArt.jsx";
import SectionTitle from "./SectionTitle.jsx";

export default function BloodMeter({ onOpenItem }) {
  const { playSound, findLiveItem, addToTray } = useStore();
  const [level, setLevel] = useState(55);
  const [pumped, setPumped] = useState(false);
  const [added, setAdded] = useState(false);

  const tier = useMemo(
    () => BLOOD_LEVELS.find((t) => level <= t.max) || BLOOD_LEVELS[BLOOD_LEVELS.length - 1],
    [level]
  );
  const rec = findLiveItem(tier.rec);
  const recUnavailable = rec?.available === false;

  const pickRecommended = () => {
    if (!rec || recUnavailable) return;
    addToTray(rec.id);
    playSound("pop");
    setAdded(true);
    setTimeout(() => setAdded(false), 1600);
  };

  const pulse = () => {
    setPumped(true);
    playSound("drop");
    try {
      confetti({
        particleCount: 35,
        spread: 65,
        origin: { y: 0.7 },
        colors: ["#F41F2E", "#F9B934", "#FFFFFF"],
      });
    } catch {
      /* ignore */
    }
    setTimeout(() => setPumped(false), 900);
  };

  return (
    <section id="blood" className="py-14 px-4">
      <div className="max-w-4xl mx-auto">
        <SectionTitle
          kicker="برگرسنج طهرونی"
          title={
            <>
              بگو چقدر <span className="hl hl-ink">گرسنه‌ای</span>، بگم چی بزنی!
            </>
          }
          sub="اسلایدر رو بکش تا سرآشپز طهرونی برگرِ دقیقاً اندازهٔ اشتهات رو برات انتخاب کنه"
        />

        <div className="pop-card p-6 sm:p-9 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row items-center gap-7 sm:gap-9">
            {/* Interactive Tehrooni Craving Gauge */}
            <div className="relative flex flex-col items-center shrink-0">
              <button
                type="button"
                onClick={pulse}
                aria-label="سنجش گرسنگی"
                className={`relative group ${pumped ? "heartbeat" : ""}`}
              >
                <svg viewBox="0 0 110 110" width="136" height="136" style={{ direction: "ltr" }}>
                  <defs>
                    <clipPath id="tehrooniGaugeClip">
                      <circle cx="55" cy="55" r="46" />
                    </clipPath>
                    <linearGradient id="tehrooniFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--gold)" />
                      <stop offset="45%" stopColor="var(--red)" />
                      <stop offset="100%" stopColor="var(--red-deep)" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="55"
                    cy="55"
                    r="48"
                    fill="var(--bg-2)"
                    stroke="var(--line)"
                    strokeWidth="3"
                  />
                  <rect
                    x="5"
                    y={105 - level}
                    width="100"
                    height={level + 6}
                    fill="url(#tehrooniFill)"
                    clipPath="url(#tehrooniGaugeClip)"
                    style={{ transition: "y 0.22s ease, height 0.22s ease" }}
                  />
                  <circle
                    cx="55"
                    cy="55"
                    r="46"
                    fill="none"
                    stroke="var(--red)"
                    strokeWidth="2.5"
                    strokeOpacity="0.65"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <Flame size={16} className="text-white drop-shadow mb-0.5" />
                  <span className="font-black text-2xl text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                    {faNum(level)}٪
                  </span>
                </div>
              </button>
              <span className="mt-2.5 text-xs sm:text-sm font-black t-red text-center max-w-[165px]">
                {tier.label}
              </span>
            </div>

            {/* Slider + Recommendation */}
            <div className="flex-1 w-full">
              <div className="flex items-center justify-between text-xs font-extrabold t-soft mb-2">
                <span className="flex items-center gap-1.5 t-ink">
                  <SlidersHorizontal size={14} className="t-red" />
                  درجهٔ گرسنگی الانِت:
                </span>
                <span className="t-red font-black">{faNum(level)} از ۱۰۰</span>
              </div>

              <input
                type="range"
                min="0"
                max="100"
                value={level}
                onChange={(e) => setLevel(Number(e.target.value))}
                className="w-full accent-[var(--red)] cursor-pointer h-2"
                dir="ltr"
                aria-label="درجه گرسنگی"
              />
              <div className="flex justify-between text-[11px] font-bold t-soft mt-1.5" dir="ltr">
                <span>یه چیز سبک 🥗</span>
                <span>مشتی و کلاسیک 🍔</span>
                <span>اورژانس استیک و بیف 🔥</span>
              </div>

              {rec && (
                <div className="mt-5 flex flex-col sm:flex-row items-center gap-4 bg-[var(--bg-2)] rounded-2xl p-4 brd">
                  <div className="shrink-0">
                    <ItemArt item={rec} size={74} />
                  </div>
                  <div className="flex-1 text-center sm:text-right">
                    <span className="text-[11px] font-black t-red mb-1 block">
                      پیشنهاد طهرونی برای تو:
                    </span>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span className="font-black font-menu t-ink text-base sm:text-lg">
                        {rec.name}
                      </span>
                      <span className="text-xs sm:text-sm font-black font-menu t-red px-2 py-0.5 rounded-lg bg-[var(--red)]/12">
                        {priceLabel(rec.price)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm t-soft mt-1.5 leading-6">{tier.copy}</p>
                  </div>
                  <div className="flex sm:flex-col gap-2 w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={pickRecommended}
                      disabled={recUnavailable}
                      className={`btn-primary flex-1 sm:flex-none rounded-xl px-4 py-2.5 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 ${
                        recUnavailable ? "opacity-45 cursor-not-allowed grayscale" : ""
                      }`}
                    >
                      <ShoppingBag size={15} />
                      {recUnavailable ? "ناموجود" : added ? "اضافه شد ✓" : "بنداز تو سینی"}
                    </button>
                    {onOpenItem && (
                      <button
                        type="button"
                        onClick={() => onOpenItem(rec)}
                        className="chip rounded-xl px-3 py-2 text-[11px] font-black t-soft hover:t-ink"
                      >
                        افزودنی / دبل
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
