import { useStore } from "../context/StoreContext.jsx";
import { BRAND, BRANCHES, faNum } from "../data/menuData.js";

export default function Marquee() {
  const { theme, settings } = useStore();
  const openH = settings?.hours?.open ?? BRAND.hours.open;
  const closeH = settings?.hours?.close ?? BRAND.hours.close;

  const branchImg = (id) => BRANCHES.find((b) => b.id === id)?.image;

  const WORDS = [
    { t: "اولین برگر شاپ تخصصی در استان اردبیل" },
    { t: "TEHROONI BURGER" },
    { t: "بیف ۱۵۰ گرمی دست‌ساز روی گریل 🔥" },
    { t: "سس مخصوص طهرونی و امریکن سس" },
    { t: "شعبه مرکزی: خیابان آذربایجان", img: branchImg("central") },
    { t: "شعبه اکسپرس: نبش میدان حُر", img: branchImg("express") },
    { t: `هر روز از ساعت ${faNum(openH)} تا ${faNum(closeH)}` },
  ];

  const row = [...WORDS, ...WORDS];

  return (
    <div
      className="overflow-hidden py-3 border-y-[1.5px] border-[var(--line)]"
      style={{
        background:
          theme === "dark"
            ? "color-mix(in srgb, var(--bg-2) 85%, transparent)"
            : "color-mix(in srgb, var(--red) 85%, transparent)",
      }}
    >
      <div className="marquee-track items-center">
        {row.map((w, i) => (
          <span
            key={i}
            className={`mx-5 font-black text-sm sm:text-base whitespace-nowrap inline-flex items-center gap-2 h-10 sm:h-11 ${
              theme === "dark" ? "t-red text-glow" : "text-white"
            }`}
          >
            {w.t}
            {w.img && (
              <img
                src={w.img}
                alt=""
                aria-hidden="true"
                className="h-8 w-12 sm:h-9 sm:w-14 rounded-lg object-cover shrink-0 ring-1 ring-white/40"
                loading="lazy"
                decoding="async"
              />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
