import { ArrowDown, Flame, MapPin, UtensilsCrossed } from "lucide-react";
import { useStore } from "../context/StoreContext.jsx";
import { BRAND, BRANCHES, faNum } from "../data/menuData.js";
import MatrixRain from "./MatrixRain.jsx";

export default function Hero() {
  const { theme, settings, isOpen } = useStore();
  const dark = theme === "dark";
  const openH = settings?.hours?.open ?? BRAND.hours.open;
  const closeH = settings?.hours?.close ?? BRAND.hours.close;

  return (
    <section
      id="top"
      className="relative overflow-hidden bg-dots pt-[84px] pb-8 sm:pt-[96px] sm:pb-12"
    >
      <MatrixRain />
      {/* Warm ambient diner glow */}
      <div
        className="absolute -top-24 right-1/4 w-[520px] h-[420px] rounded-full pointer-events-none blur-3xl opacity-35"
        style={{
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--red) 45%, transparent), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="max-w-6xl mx-auto px-4 relative">
        <div className="hero-grid items-center">
          {/* Text Column */}
          <div className="text-center md:text-right order-2 md:order-1">
            {/* Brand Heritage Pill */}
            <div
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-black mb-3.5 border border-[var(--red)]/45 bg-[var(--red)]/12 backdrop-blur-md t-red select-none"
              style={{
                boxShadow:
                  "0 0 18px rgba(244, 31, 46, 0.35), inset 0 0 12px rgba(244, 31, 46, 0.14)",
              }}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--red)] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-black ring-1 ring-white/30 animate-pulse" />
              </span>
              <span className="drop-shadow-[0_0_8px_rgba(244,31,46,0.45)]">{BRAND.slogan}</span>
            </div>

            <h1
              className={`font-black leading-[1.22] text-3xl sm:text-4xl lg:text-[2.9rem] t-ink max-w-xl mx-auto md:mx-0 ${
                dark ? "text-glow" : ""
              }`}
            >
              برگر دست‌ساز واقعی،
              <br />
              با اصالتِ <span className="hl hl-ink">طهرونی برگر</span>
            </h1>

            <p className="mt-3.5 t-soft text-xs sm:text-sm sm:leading-7 max-w-md mx-auto md:mx-0 font-medium">
              گوشت گوساله ۱۵۰ گرمی دست‌ساز روی گریل، نان رومالی تازه، پنیر گودا و موزارلای ذوب‌شده با سس مخصوص طهرونی و امریکن سس — در دو شعبه فعال اردبیل.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-6 flex flex-wrap items-center justify-center md:justify-start gap-2.5">
              <a
                href="#menu"
                className="btn-primary rounded-2xl px-6 py-3 sm:px-7 sm:py-3.5 font-extrabold flex items-center gap-2 text-xs sm:text-sm"
              >
                <Flame size={17} />
                مشاهده منو و سفارش
              </a>
              <a
                href="#blood"
                className="btn-ghost rounded-2xl px-5 py-3 sm:px-5 sm:py-3.5 font-extrabold text-xs sm:text-sm flex items-center gap-1.5"
              >
                <UtensilsCrossed size={15} />
                <span>برگرسنج طهرونی</span>
              </a>
            </div>

            {/* Quick Highlights */}
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3 max-w-md mx-auto md:mx-0">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)]/75 px-3 py-2.5 text-center">
                <span className="block text-sm sm:text-base font-black t-ink">۱۵۰ گرم</span>
                <span className="text-[10px] sm:text-[11px] font-bold t-soft">بیف دست‌ساز</span>
              </div>
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)]/75 px-3 py-2.5 text-center">
                <span className="block text-sm sm:text-base font-black t-red">
                  {faNum(BRANCHES.length)} شعبه
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold t-soft">شهرک آزادی اردبیل</span>
              </div>
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)]/75 px-3 py-2.5 text-center">
                <span className="block text-sm sm:text-base font-black t-ink">
                  {faNum(openH)} تا {faNum(closeH)}
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold t-soft">پذیرایی هر روز</span>
              </div>
            </div>

            {/* Mini branch preview strip */}
            <a
              href="#contact"
              className="mt-4 inline-flex items-center gap-2 text-[11px] sm:text-xs font-bold t-soft hover:t-ink transition-colors"
            >
              <MapPin size={14} className="t-red shrink-0" />
              <span>شعبه مرکزی (آذربایجان) و شعبه اکسپرس (میدان حُر)</span>
            </a>
          </div>

          {/* Hero Burger Visual */}
          <div className="order-1 md:order-2 flex justify-center">
            <div className="hero-burger-wrap">
              <span className="hero-burger-glow" aria-hidden="true" />
              <img
                src="/hero-burger.webp"
                alt="برگر دست‌ساز طهرونی برگر"
                className="hero-burger-image"
                width="720"
                height="720"
                fetchPriority="high"
                draggable={false}
              />
              <span className="hero-burger-shine" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Scroll cue */}
        <div className="flex justify-center mt-4 sm:mt-6">
          <a
            href="#menu"
            className="floaty t-red/80 hover:t-red p-1.5 rounded-full transition-colors"
            aria-label="رفتن به منو"
          >
            <ArrowDown size={20} />
          </a>
        </div>
      </div>
    </section>
  );
}
