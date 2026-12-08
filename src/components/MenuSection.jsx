import { AlertTriangle, Search, X } from "lucide-react";
import { MOODS, MOOD_EMOJI, faNum } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import MenuCard from "./MenuCard.jsx";
import SectionTitle from "./SectionTitle.jsx";

export default function MenuSection({ onOpenItem }) {
  const { category, setCategory, mood, setMood, query, setQuery, filteredItems, liveMenu } =
    useStore();

  const isSearching = query.trim().length > 0;
  const showMoodFilters = !isSearching && category === "burgers";

  return (
    <section id="menu" className="py-14 px-4 bg-dots">
      <div className="max-w-6xl mx-auto">
        <SectionTitle
          kicker="منوی آنلاین طهرونی برگر"
          title={
            <>
              امروز چی <span className="hl hl-ink">میل</span> داری؟
            </>
          }
          sub="همه برگرها با گوشت گوساله ۱۵۰ گرمی دست‌ساز و نان رومالی تازه آماده می‌شن — روی هر برگر بزن تا سینگل/دبل و افزودنی‌هات رو انتخاب کنی"
        />

        {/* Global Search */}
        <div className="max-w-lg mx-auto relative mb-6">
          <Search size={18} className="absolute top-1/2 right-4 -translate-y-1/2 t-soft" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در کل منو... (مثلاً استیک، ماشروم، سزار، اسپرایت)"
            className="w-full rounded-2xl brd bg-[var(--card)] px-11 py-3.5 text-sm font-bold t-ink outline-none focus:border-[var(--red)] transition-colors shadow-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute top-1/2 left-4 -translate-y-1/2 t-soft hover:t-red"
              aria-label="پاک کردن جستجو"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Category Tabs */}
        {!isSearching ? (
          <div className="flex justify-center gap-2.5 mb-5 flex-wrap">
            {Object.values(liveMenu).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`chip rounded-full px-6 py-2.5 font-black text-sm ${
                  category === c.id ? "chip-active" : ""
                }`}
              >
                {c.label}
                <span className="mr-2 text-xs opacity-75">({faNum(c.items.length)})</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold t-soft bg-[var(--card)] brd rounded-full px-4 py-1.5">
              نتایج جستجو در کل منو برای «<strong className="t-ink">{query.trim()}</strong>»:{" "}
              <strong className="t-red">{faNum(filteredItems.length)} مورد</strong>
            </span>
          </div>
        )}

        {/* Smart Mood Filters (Burgers only) */}
        {showMoodFilters && (
          <div className="flex justify-center gap-2 flex-wrap mb-9">
            {Object.entries(MOODS).map(([key, m]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMood(mood === key ? null : key)}
                className={`chip rounded-full px-3.5 py-2 font-bold text-xs sm:text-sm ${
                  mood === key ? "chip-active" : ""
                }`}
              >
                <span className="ml-1">{MOOD_EMOJI[key]}</span>
                {m.label}
              </button>
            ))}
          </div>
        )}

        {/* Menu Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredItems.map((item) => (
            <MenuCard key={item.id} item={item} onOpen={() => onOpenItem(item)} />
          ))}
        </div>

        {filteredItems.length === 0 && (
          <div className="text-center py-14 pop-card max-w-md mx-auto">
            <span className="text-4xl block mb-3">🍔</span>
            <p className="font-black t-ink text-base">موردی پیدا نشد!</p>
            <p className="t-soft text-xs sm:text-sm mt-1">
              کلمه جستجو یا فیلتر طعم رو تغییر بده.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setMood(null);
              }}
              className="mt-4 chip rounded-xl px-4 py-2 text-xs font-black t-red"
            >
              نمایش همه آیتم‌ها
            </button>
          </div>
        )}

        {/* Allergen notice */}
        <div className="max-w-2xl mx-auto mt-10 rounded-2xl bg-[var(--card)]/75 border border-[var(--line)] p-4 flex items-center gap-3">
          <AlertTriangle size={19} className="t-gold shrink-0" />
          <p className="text-xs sm:text-sm font-bold t-soft leading-6">
            در صورت داشتن حساسیت غذایی به هر ماده اولیه، لطفاً در قسمت توضیحات آشپزخانه هنگام ثبت سفارش به ما اطلاع دهید.
          </p>
        </div>
      </div>
    </section>
  );
}
