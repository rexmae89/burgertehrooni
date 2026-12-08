import { useEffect, useMemo, useState } from "react";
import { X, Plus, Minus, Leaf, Sparkles, Check } from "lucide-react";
import { MOODS, MOOD_EMOJI, MAX_BURGER_ADDONS, faNum, priceLabel } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import ItemArt from "./ItemArt.jsx";

export default function MenuItemModal({ item, onClose }) {
  const { addToTray, playSound, findLiveItem, addons } = useStore();
  const [isDouble, setIsDouble] = useState(false);
  const [qty, setQty] = useState(1);
  const [selectedAddons, setSelectedAddons] = useState([]);
  const open = Boolean(item);

  useEffect(() => {
    setIsDouble(false);
    setQty(1);
    setSelectedAddons([]);
  }, [item?.id]);

  useEffect(() => {
    if (!open) return;
    const fn = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", fn);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", fn);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const liveItem = item ? findLiveItem(item.id) || item : null;
  const availableAddons = useMemo(
    () => (addons || []).filter((a) => a.available !== false),
    [addons]
  );

  if (!liveItem) return null;

  const unavailable = liveItem.available === false;
  const isBurger = liveItem.category === "burgers" || liveItem.art?.kind === "burger";
  const basePrice = isDouble && liveItem.doublePrice ? liveItem.doublePrice : liveItem.price;
  const addonsTotal = selectedAddons.reduce((sum, aid) => {
    const found = availableAddons.find((a) => a.id === aid);
    return sum + (found?.price || 0);
  }, 0);
  const unitPrice = basePrice + addonsTotal;
  const totalPrice = unitPrice * qty;

  const toggleAddon = (id) => {
    setSelectedAddons((prev) => {
      if (prev.includes(id)) {
        playSound("drop");
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= MAX_BURGER_ADDONS) return prev;
      playSound("pop");
      return [...prev, id];
    });
  };

  const toppings = availableAddons.filter((a) => a.category !== "sauces");
  const sauces = availableAddons.filter((a) => a.category === "sauces");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      <div
        className="relative bg-[var(--card)] w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl pop-in max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header visual */}
        <div className="relative bg-dots border-b border-[var(--line)] flex justify-center pt-6 pb-4 shrink-0">
          <ItemArt item={liveItem} size={136} />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 left-4 w-9 h-9 rounded-full bg-[var(--bg)] brd flex items-center justify-center hover:bg-[var(--red)] hover:text-white transition-colors"
            aria-label="بستن"
          >
            <X size={18} />
          </button>
          {liveItem.badge && (
            <span className="absolute top-4 right-4 sticker px-3 py-1 rounded-xl text-xs font-black">
              {liveItem.badge.label}
            </span>
          )}
        </div>

        {/* Scrollable Details + Add-ons */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div className="text-center">
            <h3 className="font-black font-menu text-xl sm:text-2xl t-ink">{liveItem.name}</h3>
            <p className="font-black font-menu t-red text-lg mt-1">{priceLabel(basePrice)}</p>

            {/* Single / Double selector */}
            {liveItem.doublePrice && (
              <div className="grid grid-cols-2 gap-2 mt-4 max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    setIsDouble(false);
                    playSound("pop");
                  }}
                  className={`rounded-2xl p-2.5 border-2 text-center transition-all ${
                    !isDouble
                      ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                      : "bg-[var(--bg-2)] border-[var(--line)] t-soft"
                  }`}
                >
                  <span className="block text-xs font-black">سینگل (۱۵۰ گرم)</span>
                  <span className="block text-[11px] font-menu font-extrabold t-red mt-0.5">
                    {priceLabel(liveItem.price)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDouble(true);
                    playSound("pop");
                  }}
                  className={`rounded-2xl p-2.5 border-2 text-center transition-all ${
                    isDouble
                      ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                      : "bg-[var(--bg-2)] border-[var(--line)] t-soft"
                  }`}
                >
                  <span className="block text-xs font-black">دبل (۳۰۰ گرم)</span>
                  <span className="block text-[11px] font-menu font-extrabold t-red mt-0.5">
                    {priceLabel(liveItem.doublePrice)}
                  </span>
                </button>
              </div>
            )}

            {/* Mood chips */}
            {(liveItem.moods || []).length > 0 && isBurger && (
              <div className="flex flex-wrap justify-center gap-1.5 mt-3.5">
                {liveItem.moods.map((m) => (
                  <span key={m} className="chip rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                    {MOOD_EMOJI[m]} {MOODS[m]?.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Ingredients */}
          {(liveItem.ingredients || []).length > 0 && (
            <div className="rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] p-3.5">
              <h4 className="font-black t-ink text-xs mb-2.5 flex items-center gap-1.5">
                <Leaf size={14} className="t-red" />
                ترکیبات این آیتم:
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {liveItem.ingredients.map((ing, i) => (
                  <span
                    key={i}
                    className="text-xs font-bold t-ink bg-[var(--card)] border border-[var(--line)] rounded-xl px-2.5 py-1"
                  >
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Add-ons / Toppings Popup Section for Burgers */}
          {isBurger && availableAddons.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-black t-ink text-sm flex items-center gap-1.5">
                    <Sparkles size={15} className="t-gold" />
                    تاپینگ انتخابی (افزودنی)
                  </h4>
                  <span className="text-[11px] font-bold t-soft">
                    حداکثر {faNum(MAX_BURGER_ADDONS)} انتخاب
                  </span>
                </div>
                <span
                  className={`text-[11px] font-black px-2.5 py-1 rounded-full border ${
                    selectedAddons.length >= MAX_BURGER_ADDONS
                      ? "bg-[var(--red)]/15 border-[var(--red)]/40 t-red"
                      : "bg-[var(--bg-2)] border-[var(--line)] t-soft"
                  }`}
                >
                  {faNum(selectedAddons.length)} از {faNum(MAX_BURGER_ADDONS)}
                </span>
              </div>

              {toppings.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {toppings.map((addon) => {
                    const checked = selectedAddons.includes(addon.id);
                    const limitReached = !checked && selectedAddons.length >= MAX_BURGER_ADDONS;
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        disabled={limitReached}
                        onClick={() => toggleAddon(addon.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-right transition-all ${
                          checked
                            ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                            : limitReached
                            ? "bg-[var(--bg-2)] border-[var(--line)] t-soft opacity-45 cursor-not-allowed"
                            : "bg-[var(--bg-2)] border-[var(--line)] t-soft hover:t-ink"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 ${
                              checked
                                ? "bg-[var(--red)] border-[var(--red)] text-white"
                                : "border-[var(--line)] bg-[var(--card)]"
                            }`}
                          >
                            {checked && <Check size={11} />}
                          </span>
                          <span className="text-xs font-extrabold truncate">{addon.name}</span>
                        </span>
                        <span className="text-[11px] font-black font-menu t-red shrink-0">
                          +{faNum(addon.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {sauces.length > 0 && (
                <div>
                  <span className="block text-[11px] font-bold t-soft mb-1.5">سس‌های دیپ اضافه:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {sauces.map((addon) => {
                      const checked = selectedAddons.includes(addon.id);
                      const limitReached = !checked && selectedAddons.length >= MAX_BURGER_ADDONS;
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          disabled={limitReached}
                          onClick={() => toggleAddon(addon.id)}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-right transition-all ${
                            checked
                              ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                              : limitReached
                              ? "bg-[var(--bg-2)] border-[var(--line)] t-soft opacity-45 cursor-not-allowed"
                              : "bg-[var(--bg-2)] border-[var(--line)] t-soft hover:t-ink"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 ${
                                checked
                                  ? "bg-[var(--red)] border-[var(--red)] text-white"
                                  : "border-[var(--line)] bg-[var(--card)]"
                              }`}
                            >
                              {checked && <Check size={11} />}
                            </span>
                            <span className="text-xs font-extrabold truncate">{addon.name}</span>
                          </span>
                          <span className="text-[11px] font-black font-menu t-red shrink-0">
                            +{faNum(addon.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-5 py-4 border-t border-[var(--line)] bg-[var(--card)] flex items-center gap-3 shrink-0">
          {/* Quantity Control */}
          <div className="flex items-center gap-2 bg-[var(--bg-2)] border border-[var(--line)] rounded-2xl p-1.5">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="w-8 h-8 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center t-ink"
              aria-label="کم کردن تعداد"
            >
              <Minus size={14} />
            </button>
            <span className="w-6 text-center font-black text-sm t-ink">{faNum(qty)}</span>
            <button
              type="button"
              onClick={() => setQty((q) => Math.min(20, q + 1))}
              className="w-8 h-8 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center t-ink"
              aria-label="افزایش تعداد"
            >
              <Plus size={14} />
            </button>
          </div>

          <button
            type="button"
            disabled={unavailable}
            onClick={() => {
              if (unavailable) return;
              const targetId = isDouble && liveItem.doublePrice ? `${liveItem.id}-double` : liveItem.id;
              addToTray(targetId, qty, isBurger ? selectedAddons : []);
              playSound("pop");
              onClose();
            }}
            className={`btn-primary rounded-2xl px-4 py-3 font-black text-xs sm:text-sm flex-1 flex items-center justify-between gap-2 ${
              unavailable ? "opacity-45 cursor-not-allowed grayscale" : ""
            }`}
          >
            <span>
              {unavailable ? "فعلاً ناموجود" : "افزودن به سینی"}
            </span>
            {!unavailable && (
              <span className="font-menu bg-black/20 px-2.5 py-0.5 rounded-lg text-xs">
                {priceLabel(totalPrice)}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
