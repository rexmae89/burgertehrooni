import { ArrowDown, Flame } from "lucide-react";
import { useStore } from "../context/StoreContext.jsx";

const STICKERS = [
  { emoji: "🍔", top: "18%", left: "6%", size: 34, r: "-8deg", d: 0 },
  { emoji: "🍟", top: "72%", left: "8%", size: 28, r: "10deg", d: 1.2 },
  { emoji: "🥓", top: "20%", left: "90%", size: 28, r: "6deg", d: 0.6 },
  { emoji: "🧀", top: "74%", left: "88%", size: 26, r: "-10deg", d: 1.8 },
];

export default function Hero() {
  const { theme } = useStore();
  const matrix = theme === "matrix";

  return (
    <section id="top" className="relative overflow-hidden bg-dots pt-[72px] pb-4 sm:pt-[82px] sm:pb-8">
      {STICKERS.map((s, i) => (
        <span
          key={i}
          className={`hero-sticker floaty absolute select-none pointer-events-none hidden sm:block ${
            matrix ? "opacity-25" : "opacity-60"
          }`}
          style={{
            top: s.top,
            left: s.left,
            fontSize: `${s.size}px`,
            "--r": s.r,
            animationDelay: `${s.d}s`,
          }}
          aria-hidden="true"
        >
          {s.emoji}
        </span>
      ))}

      <div className="max-w-6xl mx-auto px-4 relative">
        <div className="hero-grid items-center">
          {/* Text content (starts on the right in RTL) */}
          <div className="hero-text-col text-center md:text-right order-2 md:order-1">
            {/* Small status badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-black mb-2.5 sm:mb-3 border border-[var(--red)]/40 bg-[var(--red)]/12 text-[var(--red)] select-none backdrop-blur-sm shadow-[0_0_14px_rgba(255,42,59,0.2)]">
              <span className="w-2 h-2 rounded-full bg-[var(--red)] animate-pulse shadow-[0_0_10px_var(--red)]" />
              <span className="drop-shadow-[0_0_8px_rgba(255,42,59,0.65)]">
                طعمی فراتر از{" "}
                <strong className={matrix ? "text-white text-glow" : "text-[#142850]"}>
                  ماتریکس
                </strong>
              </span>
            </div>

            <h1
              className={`font-black leading-[1.2] text-2xl sm:text-4xl lg:text-[2.75rem] t-ink max-w-xl mx-auto md:mx-0 ${
                matrix ? "text-glow" : ""
              }`}
            >
              اگه روبراه نیستی،
              <br />
              شاید <span className="t-red">برگر خونت</span> پایینه
              <span className="t-red"> 🩸</span>
            </h1>

            <p className="mt-2.5 t-soft text-xs sm:text-sm sm:leading-7 max-w-md mx-auto md:mx-0">
              طهرونی برگر اردبیل — بیف ۱۵۰ گرمی دست‌ساز روی آتش، نان بریوش تازه و سس مخصوص. هر روز ۱۲ تا ۲۴ منتظرتونیم!
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center md:justify-start gap-2.5">
              <a
                href="#menu"
                className="btn-primary rounded-xl px-5 py-2.5 sm:px-6 sm:py-3 font-extrabold flex items-center gap-2 text-xs sm:text-sm shadow-lg shadow-red-500/20"
              >
                <Flame size={17} />
                سفارش آنلاین
              </a>
              <a
                href="#blood"
                className="btn-ghost rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 font-extrabold text-xs sm:text-sm flex items-center gap-1.5"
              >
                <span>برگرسنج گرسنگی</span>
                <span>🩸</span>
              </a>
            </div>

            {/* Quick stats */}
            <div className="mt-5 inline-flex items-center justify-center md:justify-start gap-4 sm:gap-6 py-2 px-3.5 rounded-xl border border-[var(--line)] bg-[var(--card)]/60 text-[11px] sm:text-xs font-bold t-soft">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base t-ink font-black">۱۰+</span>
                <span>برگر امضادار</span>
              </div>
              <span className="w-px h-3.5 bg-[var(--line)]" />
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base t-ink font-black">۱۵۰ گرم</span>
                <span>بیف دست‌ساز</span>
              </div>
              <span className="w-px h-3.5 bg-[var(--line)]" />
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base t-ink font-black">۱۲–۲۴</span>
                <span>ساعت کاری</span>
              </div>
            </div>
          </div>

          {/* Burger visual column */}
          <div className="hero-burger-col order-1 md:order-2 flex justify-center">
            <div className="hero-burger-wrap">
              <span className="hero-burger-glow" aria-hidden="true" />
              <img
                src="/hero-burger.png"
                alt="برگر امضادار طهرونی برگر"
                className="hero-burger-image"
                width="1254"
                height="1254"
                draggable={false}
              />
              <span className="hero-burger-shine" />
            </div>
          </div>
        </div>

        {/* Scroll cue */}
        <div className="flex justify-center mt-3 sm:mt-5">
          <a
            href="#blood"
            className="hero-scroll-cue floaty t-red p-1"
            aria-label="برو به بخش برگرسنج"
          >
            <ArrowDown size={20} />
          </a>
        </div>
      </div>
    </section>
  );
}
