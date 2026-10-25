import { ArrowDown, Flame } from "lucide-react";
import { useStore } from "../context/StoreContext.jsx";

const STICKERS = [
  { emoji: "🍔", top: "12%", left: "6%", size: 52, r: "-8deg", d: 0 },
  { emoji: "🍟", top: "64%", left: "3%", size: 46, r: "10deg", d: 1.2 },
  { emoji: "🥓", top: "22%", left: "88%", size: 44, r: "6deg", d: 0.6 },
  { emoji: "🧀", top: "70%", left: "90%", size: 40, r: "-12deg", d: 1.8 },
  { emoji: "🥤", top: "8%", left: "72%", size: 42, r: "4deg", d: 2.4 },
  { emoji: "🌶️", top: "78%", left: "50%", size: 38, r: "-6deg", d: 0.9 },
  { emoji: "⭐", top: "6%", left: "38%", size: 34, r: "8deg", d: 3 },
  { emoji: "🍅", top: "86%", left: "18%", size: 36, r: "-4deg", d: 2.1 },
];

export default function Hero() {
  const { theme } = useStore();
  const matrix = theme === "matrix";

  return (
    <section id="top" className="relative overflow-hidden bg-dots pt-[76px] pb-6 sm:pt-[90px] sm:pb-10">
      {STICKERS.map((s, i) => (
        <span
          key={i}
          className={`hero-sticker floaty absolute select-none pointer-events-none ${matrix ? "opacity-40" : "opacity-90"}`}
          style={{
            top: s.top,
            left: s.left,
            fontSize: s.size,
            "--r": s.r,
            animationDelay: `${s.d}s`,
          }}
          aria-hidden
        >
          {s.emoji}
        </span>
      ))}

      <div className="max-w-6xl mx-auto px-4 relative">
        <div className="hero-grid">
          <div className="hero-burger-wrap">
            <span className="hero-burger-glow" aria-hidden="true" />
            <img
              src="/hero-burger.webp"
              alt="برگر امضادار برگر گایز"
              className="hero-burger-image"
              width="1084"
              height="1451"
              draggable={false}
            />
            <span className="hero-burger-shine" />
          </div>

          <div className="text-center">
            <span
              className="hero-matrix-badge inline-flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-black mb-3 sm:mb-4 pointer-events-none whitespace-nowrap border border-red-500/40 select-none"
              style={{
                backgroundColor: matrix ? "#0d0e12" : "#1a1d24",
                color: "#f2f3f5",
                boxShadow: matrix
                  ? "2px 3px 0 rgba(0, 0, 0, 0.95), 0 0 18px rgba(255, 42, 59, 0.4)"
                  : "2px 3px 0 rgba(20, 40, 80, 0.85)",
              }}
            >
              🔥 طعمی فراتر از{" "}
              <span className="t-red text-glow">ماتریکس</span>
            </span>

            <h1
              className={`font-black leading-[1.15] text-3xl sm:text-5xl lg:text-6xl t-ink max-w-3xl mx-auto ${matrix ? "text-glow" : ""}`}
            >
              اگه روبراه نیستی
              <br />
              شاید <span className="t-red">برگر خونت</span> پایینه
              <span className="t-red"> 🩸</span>
            </h1>

            <p className="mt-2.5 sm:mt-3 t-soft text-sm sm:text-lg max-w-md mx-auto leading-relaxed sm:leading-8">
              برگر گایز اردبیل — حال‌وهوایی که از ماتریکس زده بیرون. از ساعت ۱۲ تا ۲۴ منتظرتونیم!
            </p>

            <div className="mt-4 sm:mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <a href="#menu" className="btn-primary rounded-xl sm:rounded-2xl px-5 py-2.5 sm:px-6 sm:py-3.5 font-extrabold flex items-center gap-2 text-sm sm:text-base">
                <Flame size={18} />
                سفارش بده!
              </a>
              <a href="#blood" className="btn-ghost rounded-xl sm:rounded-2xl px-5 py-2.5 sm:px-6 sm:py-3.5 font-extrabold text-sm sm:text-base">
                برگر خونم چقدره؟ 🩸
              </a>
            </div>

            <div className="mt-4 sm:mt-7 flex items-center justify-center gap-4 sm:gap-6 text-xs sm:text-sm font-bold t-soft">
              <span className="flex flex-col items-center">
                <span className="text-lg sm:text-xl t-ink font-black">۱۰+</span>
                <span>برگر امضادار</span>
              </span>
              <span className="w-px h-6 sm:h-8 bg-[var(--line)]" />
              <span className="flex flex-col items-center">
                <span className="text-lg sm:text-xl t-ink font-black">۱۲ تا ۲۴</span>
                <span>هر روز باز</span>
              </span>
              <span className="w-px h-6 sm:h-8 bg-[var(--line)]" />
              <span className="flex flex-col items-center">
                <span className="text-lg sm:text-xl t-ink font-black">۱۵۰ گرم</span>
                <span>بیف دست‌ساز</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-center mt-3 sm:mt-6">
          <a href="#blood" className="hero-scroll-cue floaty t-red" aria-label="برو پایین">
            <ArrowDown size={24} />
          </a>
        </div>
      </div>
    </section>
  );
}
