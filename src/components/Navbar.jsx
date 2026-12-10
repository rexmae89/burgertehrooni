import { useEffect, useState } from "react";
import {
  Moon,
  Sun,
  ShoppingBag,
  Volume2,
  VolumeX,
  Clock,
  ClipboardList,
  UserRound,
} from "lucide-react";
import { useStore } from "../context/StoreContext.jsx";
import { BRAND, faNum } from "../data/menuData.js";

const NAV_LINKS = [
  { href: "#menu", label: "منو" },
  { href: "#blood", label: "برگرسنج" },
  { href: "#story", label: "درباره ما" },
  { href: "#contact", label: "شعبه‌ها" },
];

function OpenStatus() {
  const { isOpen, clock, settings } = useStore();
  const openH = settings?.hours?.open ?? BRAND.hours.open;
  const closeH = settings?.hours?.close ?? BRAND.hours.close;

  return (
    <div
      className="hidden xl:flex items-center gap-2 text-xs chip rounded-full px-3 py-1.5"
      title="بر اساس ساعت تهران"
    >
      <span
        className={`w-2 h-2 rounded-full ${
          isOpen ? "bg-[#1fa363] pulse-dot" : "bg-[var(--red)] pulse-dot-closed"
        }`}
      />
      <span className="font-extrabold">{isOpen ? "باز و آماده سفارش" : "خارج از ساعت کاری"}</span>
      <span className="t-soft flex items-center gap-1">
        <Clock size={12} />
        {faNum(clock.hour)}:{faNum(clock.minute).padStart(2, "۰")} ({faNum(openH)}–{faNum(closeH)})
      </span>
    </div>
  );
}

export default function Navbar({ onOpenTray }) {
  const { theme, toggleTheme, trayCount, activeOrderCount, soundOn, toggleSound, customer } =
    useStore();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled ? "card-shadow" : ""
      }`}
      style={{
        background: scrolled
          ? "color-mix(in srgb, var(--bg) 90%, transparent)"
          : "color-mix(in srgb, var(--bg) 65%, transparent)",
        backdropFilter: "blur(14px)",
        borderBottom: scrolled ? "1.5px solid var(--line)" : "1.5px solid transparent",
      }}
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-4 h-[68px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Logo */}
        <a href="#top" className="flex items-center gap-2.5 shrink-0">
          <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden sticker-shadow shrink-0 ring-2 ring-[var(--red)]/35">
            <img src="/logo.webp" alt="طهرونی برگر" className="w-full h-full object-cover" />
          </span>
          <span className="font-black text-base sm:text-lg t-ink leading-none">
            طهرونی <span className="t-red">برگر</span>
            <span className="block text-[9px] sm:text-[10px] font-bold t-soft tracking-wider mt-0.5">
              TEHROONI BURGER • اردبیل
            </span>
          </span>
        </a>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-1" aria-label="منوی اصلی">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold t-soft hover:t-ink hover:bg-[var(--card)] transition-colors"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <OpenStatus />

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onOpenTray("account")}
            className="chip rounded-full w-9 h-9 sm:w-auto sm:px-3 sm:h-10 flex items-center justify-center gap-1.5 text-xs font-extrabold"
            aria-label={customer ? "حساب من" : "ورود یا ثبت‌نام"}
            title={customer ? `حساب ${customer.name}` : "ورود یا ثبت‌نام"}
          >
            <UserRound size={17} className={customer ? "t-red" : ""} />
            <span className="hidden lg:inline max-w-[90px] truncate">
              {customer ? customer.name : "ورود"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTray("track")}
            className="relative chip rounded-full w-9 h-9 sm:w-auto sm:px-3 sm:h-10 flex items-center justify-center gap-1.5 text-xs font-extrabold"
            aria-label="پیگیری سفارش"
            title="پیگیری وضعیت سفارش"
          >
            <ClipboardList size={17} />
            <span className="hidden lg:inline">پیگیری</span>
            {activeOrderCount > 0 && (
              <span className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-[var(--bg)] animate-pulse">
                {faNum(activeOrderCount)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSound}
            className="chip rounded-full w-9 h-9 sm:w-10 sm:h-10 hidden sm:flex items-center justify-center"
            aria-label={soundOn ? "قطع صدا" : "وصل صدا"}
            title={soundOn ? "قطع صدای دکمه‌ها" : "وصل صدای دکمه‌ها"}
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="chip rounded-full w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center"
            aria-label="تغییر تم روز و شب"
            title={theme === "dark" ? "حالت روز (کلاسیک)" : "حالت شب (نئون)"}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>

          <button
            type="button"
            onClick={() => onOpenTray("cart")}
            className="relative btn-primary rounded-full px-3 sm:px-4 h-9 sm:h-10 flex items-center gap-1.5 sm:gap-2 font-extrabold text-xs sm:text-sm"
            aria-label="سینی سفارش"
          >
            <ShoppingBag size={16} />
            <span className="hidden sm:inline">سینی من</span>
            {trayCount > 0 && (
              <span className="pop-in absolute -top-1.5 -left-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-[var(--gold)] text-[#1a1410] text-[11px] font-black flex items-center justify-center border-2 border-[var(--bg)]">
                {faNum(trayCount)}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
