import { Plus, SlidersHorizontal, Check } from "lucide-react";
import { faNum, priceLabel } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import ItemArt from "./ItemArt.jsx";

const BADGE_STYLE = {
  signature: "sticker",
  hot: "bg-[var(--red)] text-white",
  spicy: "bg-[#23191c] text-[#ff8a65] border border-[#ff8a65]/40",
};

export default function MenuCard({ item, onOpen }) {
  const { addToTray, playSound, getItemCountInTray } = useStore();
  const unavailable = item.available === false;
  const inTrayCount = getItemCountInTray(item.id);
  const isBurger = item.category === "burgers";

  const quickAdd = (e) => {
    e.stopPropagation();
    if (unavailable) return;
    addToTray(item.id);
    playSound("pop");
  };

  return (
    <article
      onClick={onOpen}
      className={`group pop-card pop-card-interactive p-4 sm:p-5 cursor-pointer relative flex flex-col justify-between select-none ${
        unavailable ? "opacity-60" : ""
      }`}
    >
      {/* Status / Highlight Badge */}
      {unavailable ? (
        <span className="absolute top-3.5 left-3.5 px-2.5 py-1 rounded-lg text-[10px] font-black z-10 bg-zinc-800 text-zinc-200 border border-zinc-600">
          فعلاً ناموجود
        </span>
      ) : (
        item.badge && (
          <span
            className={`absolute top-3.5 left-3.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-black z-10 ${
              BADGE_STYLE[item.badge.type] || "sticker"
            }`}
          >
            {item.badge.label}
          </span>
        )
      )}

      {/* In-Cart Count Pill */}
      {inTrayCount > 0 && (
        <span className="absolute top-3.5 right-3.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-white flex items-center gap-1 shadow-md z-10">
          <Check size={11} />
          {faNum(inTrayCount)} در سینی
        </span>
      )}

      <div>
        {/* Product Visual */}
        <div className="flex justify-center pt-3 pb-2">
          <ItemArt item={item} size={104} />
        </div>

        {/* Title */}
        <h3 className="font-black font-menu t-ink text-base sm:text-[1.06rem] text-center leading-6 mt-1">
          {item.name}
        </h3>

        {/* Ingredients Preview */}
        <p className="text-[11px] sm:text-xs t-soft text-center mt-2 leading-5 line-clamp-2 min-h-[2.5rem]">
          {(item.ingredients || []).join("، ")}
        </p>
      </div>

      {/* Price & Actions Footer */}
      <div className="mt-4 pt-3.5 border-t border-[var(--line)] flex items-end justify-between gap-2">
        <div className="text-right">
          <div className="flex items-center gap-1.5">
            {item.doublePrice && (
              <span className="text-[10px] font-extrabold t-soft">سینگل:</span>
            )}
            <span className="font-black font-menu t-red text-sm sm:text-base leading-tight">
              {priceLabel(item.price)}
            </span>
          </div>
          {item.doublePrice ? (
            <p className="text-[11px] font-bold t-soft mt-0.5 font-menu">
              دبل: <span className="t-ink font-black">{priceLabel(item.doublePrice)}</span>
            </p>
          ) : (
            <p className="text-[10px] font-bold t-soft mt-0.5">
              {isBurger ? "قابل سفارش با افزودنی" : "آماده سرو"}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isBurger && !unavailable && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
              className="chip rounded-xl px-2.5 h-9 flex items-center gap-1 text-[11px] font-black t-ink"
              title="انتخاب دبل و افزودنی‌ها"
            >
              <SlidersHorizontal size={13} className="t-red" />
              <span>سفارشی</span>
            </button>
          )}
          <button
            type="button"
            onClick={quickAdd}
            disabled={unavailable}
            className={`btn-primary rounded-xl h-9 px-3 flex items-center justify-center gap-1 text-xs font-black shrink-0 ${
              unavailable ? "opacity-40 cursor-not-allowed grayscale" : ""
            }`}
            aria-label={`افزودن ${item.name} به سینی`}
          >
            <Plus size={16} />
            {!isBurger && <span>افزودن</span>}
          </button>
        </div>
      </div>
    </article>
  );
}
