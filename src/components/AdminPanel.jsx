import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Lock,
  LogOut,
  Bell,
  BellOff,
  Check,
  X,
  Printer,
  Trash2,
  Eye,
  BarChart3,
  Utensils,
  Settings,
  Flame,
  RefreshCw,
  Search,
  Home,
  Phone,
  MapPin,
  Clock,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Volume2,
  Table as TableIcon,
  RotateCcw,
  Plus,
  Pencil,
  Image as ImageIcon,
  Upload,
  Sparkles,
} from "lucide-react";
import {
  faNum,
  priceLabel,
  BRAND,
  BRANCHES,
  getBranchById,
  MOODS,
  MOOD_EMOJI,
  FOOD_ICON_EMOJIS,
  GALLERY_IMAGES,
  FOOD_ART_PRESETS,
} from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import ItemArt from "./ItemArt.jsx";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_META,
  PAYMENT_STATUS_META,
  compressImageToDataUrl,
  adminMeApi,
  adminChangePinApi,
  adminDeleteOrderApi,
  adminOrdersApi,
  adminStatsApi,
  adminLoginApi,
  adminLogoutApi,
  adminPatchOrderApi,
  adminUpdateMenuApi,
  adminCreateMenuItemApi,
  adminDeleteMenuItemApi,
  adminUpdateAddonsApi,
  adminUpdateSettingsApi,
  formatDateTimeFa,
  formatTimeFa,
  normalizeDigits,
  timeAgoFa,
} from "../utils/ordersApi.js";

/* Turns "650,000" / "۶۵۰٬۰۰۰" / 650000 into 650000. */
const digitsToNumber = (value) => {
  const digits = normalizeDigits(String(value ?? "")).replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
};

function PrintReceiptSheet({ order }) {
  if (!order) return null;
  const typeMeta = ORDER_TYPE_META[order.orderType] || ORDER_TYPE_META.dine_in;
  const payMeta = PAYMENT_STATUS_META[order.paymentStatus] || PAYMENT_STATUS_META.pending_verification;
  const branch = getBranchById(order.branchId);

  return (
    <div id="print-receipt-area" dir="rtl">
      <div className="receipt-sheet">
        <div className="receipt-center">
          <div className="receipt-brand">TEHROONI BURGER • طهرونی برگر</div>
          <div className="receipt-sub">{branch.name}</div>
          <div className="receipt-sub">{branch.address}</div>
          <div className="receipt-sub">تلفن: {branch.phoneDisplay}</div>
        </div>

        <div className="receipt-divider" />

        <div className="receipt-row receipt-bold">
          <span>کد سفارش:</span>
          <span dir="ltr">{order.orderCode}</span>
        </div>
        <div className="receipt-row">
          <span>زمان ثبت:</span>
          <span>{formatDateTimeFa(order.createdAt)}</span>
        </div>
        <div className="receipt-row receipt-bold">
          <span>نوع تحویل:</span>
          <span>
            {typeMeta.shortLabel}
            {order.tableNumber ? ` (میز ${faNum(order.tableNumber)})` : ""}
          </span>
        </div>
        {order.customerName && (
          <div className="receipt-row">
            <span>مشتری:</span>
            <span>{order.customerName}</span>
          </div>
        )}
        {order.customerPhone && (
          <div className="receipt-row">
            <span>تماس:</span>
            <span dir="ltr">{order.customerPhone}</span>
          </div>
        )}
        {order.pickupTime && order.orderType === "pickup" && (
          <div className="receipt-row">
            <span>زمان تحویل:</span>
            <span>{order.pickupTime}</span>
          </div>
        )}
        {order.address && order.orderType === "delivery" && (
          <div className="receipt-block">
            <strong>آدرس:</strong> {order.address}
          </div>
        )}

        <div className="receipt-divider" />

        <table className="receipt-table">
          <thead>
            <tr>
              <th>آیتم</th>
              <th>تعداد</th>
              <th>مبلغ</th>
            </tr>
          </thead>
          <tbody>
            {(order.items || []).map((line, i) => (
              <tr key={i}>
                <td>
                  <div>{line.name}</div>
                  {Array.isArray(line.addons) && line.addons.length > 0 && (
                    <div style={{ fontSize: "9px", color: "#444" }}>
                      + {line.addons.map((a) => a.name).join("، ")}
                    </div>
                  )}
                </td>
                <td>{faNum(line.qty)}</td>
                <td>{faNum(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {order.notes && (
          <div className="receipt-notes">
            <strong>توضیحات آشپزخانه:</strong> {order.notes}
          </div>
        )}

        <div className="receipt-divider" />

        <div className="receipt-row">
          <span>جمع اقلام:</span>
          <span>{priceLabel(order.subtotal)}</span>
        </div>
        {order.deliveryFee > 0 && (
          <div className="receipt-row">
            <span>هزینه پیک:</span>
            <span>{priceLabel(order.deliveryFee)}</span>
          </div>
        )}
        <div className="receipt-row receipt-total">
          <span>جمع کل:</span>
          <span>{priceLabel(order.total)}</span>
        </div>
        <div className="receipt-row">
          <span>وضعیت پرداخت:</span>
          <span>{payMeta.label}</span>
        </div>

        <div className="receipt-divider" />
        <div className="receipt-center receipt-sub">نوش جان! طهرونی برگر اردبیل</div>
      </div>
    </div>
  );
}

function MenuItemEditorModal({ item, defaultCategory = "burgers", onClose, onSaved, onError }) {
  const isNew = !item;
  const canChangeCategory = isNew || Boolean(item?.isCustom);

  const initialMode = item?.image ? "photo" : item?.icon ? "emoji" : "svg";
  const defaultSvgForCat = (cat) => {
    if (cat === "salads") return { kind: "salad" };
    if (cat === "drinks") return { kind: "drink", variant: "cola" };
    return { kind: "burger", extra: null, sauce: "#D91B2B" };
  };

  const [category, setCategory] = useState(item?.category || defaultCategory);
  const [name, setName] = useState(item?.name || "");
  const [price, setPrice] = useState(item?.price != null ? String(item.price) : "");
  const [doublePrice, setDoublePrice] = useState(
    item?.doublePrice != null ? String(item.doublePrice) : ""
  );
  const [available, setAvailable] = useState(item ? item.available !== false : true);
  const [ingredientsText, setIngredientsText] = useState(
    (item?.ingredients || []).join("، ")
  );
  const [note, setNote] = useState(item?.note || "");
  const [badgeType, setBadgeType] = useState(item?.badge?.type || "none");
  const [badgeLabel, setBadgeLabel] = useState(item?.badge?.label || "");
  const [moods, setMoods] = useState(item?.moods?.length ? item.moods : ["classic"]);

  const [visualMode, setVisualMode] = useState(initialMode);
  const [imageUrl, setImageUrl] = useState(item?.image || "");
  const [imageDataUrl, setImageDataUrl] = useState("");
  const [emojiIcon, setEmojiIcon] = useState(item?.icon || "🍔");
  const [selectedArt, setSelectedArt] = useState(
    item?.art || defaultSvgForCat(item?.category || defaultCategory)
  );

  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState("");
  const fileInputRef = useRef(null);

  const previewItem = useMemo(() => {
    const parsedPrice = Number(normalizeDigits(price).replace(/[^\d]/g, "")) || 0;
    return {
      name: name.trim() || "نام محصول جدید",
      price: parsedPrice,
      image: visualMode === "photo" ? imageDataUrl || imageUrl || null : null,
      icon: visualMode === "emoji" ? emojiIcon.trim() || "🍔" : null,
      art: visualMode === "svg" ? selectedArt : defaultSvgForCat(category),
      badge:
        badgeType !== "none" && badgeLabel.trim()
          ? { type: badgeType, label: badgeLabel.trim() }
          : null,
    };
  }, [name, price, visualMode, imageDataUrl, imageUrl, emojiIcon, selectedArt, category, badgeType, badgeLabel]);

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setLocalError("");
      const compressed = await compressImageToDataUrl(file, 900, 0.86, true);
      setImageDataUrl(compressed);
      setImageUrl("");
      setVisualMode("photo");
    } catch (err) {
      setLocalError(err.message || "خطا در پردازش تصویر");
    }
  };

  const toggleMood = (key) => {
    setMoods((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((m) => m !== key)
          : prev
        : [...prev, key]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError("");

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setLocalError("نام محصول باید حداقل ۲ کاراکتر باشد.");
      return;
    }

    const cleanPrice = Number(normalizeDigits(price).replace(/[^\d]/g, ""));
    if (!cleanPrice || cleanPrice <= 0) {
      setLocalError("لطفاً قیمت پایه معتبر (بیشتر از صفر) وارد کنید.");
      return;
    }

    const cleanDoubleRaw = normalizeDigits(doublePrice).replace(/[^\d]/g, "");
    const cleanDouble = cleanDoubleRaw ? Number(cleanDoubleRaw) : null;

    if (visualMode === "photo" && !imageDataUrl && !imageUrl) {
      setLocalError("لطفاً یک تصویر آپلود کنید یا از گالری تصاویر آماده انتخاب کنید.");
      return;
    }
    if (visualMode === "emoji" && !emojiIcon.trim()) {
      setLocalError("لطفاً یک آیکون یا ایموجی انتخاب کنید.");
      return;
    }

    const ingredients = ingredientsText
      .split(/[\n،,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const badge =
      badgeType === "none" || !badgeLabel.trim()
        ? null
        : { type: badgeType, label: badgeLabel.trim().slice(0, 24) };

    const visualPayload =
      visualMode === "photo"
        ? imageDataUrl
          ? { imageDataUrl, icon: null }
          : { image: imageUrl, icon: null }
        : visualMode === "emoji"
        ? { image: null, icon: emojiIcon.trim().slice(0, 16) }
        : { image: null, icon: null, art: selectedArt };

    const payload = {
      ...(isNew ? {} : { itemId: item.id }),
      ...(canChangeCategory ? { category } : {}),
      name: cleanName,
      price: cleanPrice,
      doublePrice: cleanDouble,
      available,
      ingredients,
      note: note.trim() || null,
      badge,
      moods,
      ...visualPayload,
    };

    setSaving(true);
    try {
      if (isNew) {
        await adminCreateMenuItemApi(payload);
        onSaved(`محصول جدید «${cleanName}» به منو اضافه شد ✓`, category, null);
      } else {
        await adminUpdateMenuApi(payload);
        onSaved(`تغییرات «${cleanName}» ذخیره شد ✓`, canChangeCategory ? category : item.category, item.id);
      }
    } catch (err) {
      if (err?.status === 401) {
        onError(err);
        onClose();
      } else {
        setLocalError(err.message || "خطا در ذخیره محصول");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="bg-[var(--card)] w-full max-w-2xl rounded-t-3xl sm:rounded-3xl border-2 border-[var(--line)] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="t-red" />
            <h3 className="font-black text-base t-ink">
              {isNew ? "افزودن محصول جدید به منو" : `ویرایش محصول: ${item.name}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[var(--bg-2)] border border-[var(--line)] flex items-center justify-center t-soft hover:t-ink"
            aria-label="بستن"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Live Preview Banner */}
          <div className="rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] p-3.5 flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center shrink-0 overflow-hidden">
              <ItemArt item={previewItem} size={72} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm t-ink truncate">{previewItem.name}</span>
                {previewItem.badge && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-[var(--red)] text-white">
                    {previewItem.badge.label}
                  </span>
                )}
              </div>
              <p className="text-xs font-black t-red mt-1">
                {previewItem.price > 0 ? priceLabel(previewItem.price) : "قیمت را وارد کنید"}
              </p>
              <p className="text-[11px] t-soft font-bold mt-1">
                حالت نمایش فعلی:{" "}
                {visualMode === "photo"
                  ? "تصویر محصول"
                  : visualMode === "emoji"
                  ? "آیکون ایموجی"
                  : "آیکون وکتور اختصاصی (SVG)"}
              </p>
            </div>
          </div>

          {localError && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-3.5 py-2.5 text-xs font-bold text-red-400 flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{localError}</span>
            </div>
          )}

          {/* Core Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {canChangeCategory && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-black t-ink mb-1.5">دسته‌بندی منو</label>
                <div className="flex gap-2 flex-wrap">
                  {[
                    { id: "burgers", label: "🍔 برگرها" },
                    { id: "salads", label: "🥗 سالاد" },
                    { id: "drinks", label: "🥤 نوشیدنی" },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCategory(c.id);
                        if (isNew && visualMode === "svg") {
                          setSelectedArt(defaultSvgForCat(c.id));
                        }
                      }}
                      className={`chip rounded-xl px-4 py-2 text-xs font-black ${
                        category === c.id ? "chip-active" : ""
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-black t-ink mb-1">نام محصول *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً: دوبل استیک طهرونی یا سالاد ویژه"
                className="w-full rounded-xl brd bg-[var(--bg-2)] px-3.5 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
              />
            </div>

            <div>
              <label className="block text-xs font-black t-ink mb-1">قیمت پایه (تومان) *</label>
              <input
                dir="ltr"
                inputMode="numeric"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="650000"
                className="w-full rounded-xl brd bg-[var(--bg-2)] px-3.5 py-2.5 text-xs font-black t-ink outline-none focus:border-[var(--red)]"
              />
            </div>

            <div>
              <label className="block text-xs font-black t-ink mb-1">
                قیمت دبل (تومان — اختیاری)
              </label>
              <input
                dir="ltr"
                inputMode="numeric"
                value={doublePrice}
                onChange={(e) => setDoublePrice(e.target.value)}
                placeholder="خالی = بدون دبل"
                className="w-full rounded-xl brd bg-[var(--bg-2)] px-3.5 py-2.5 text-xs font-black t-ink outline-none focus:border-[var(--red)]"
              />
            </div>
          </div>

          {/* Visual Picker: Photo vs SVG Icon vs Emoji Icon */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg-2)]/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-black t-ink flex items-center gap-1.5">
                <ImageIcon size={15} className="t-red" />
                تصویر یا آیکون غذا
              </span>
              <div className="flex gap-1.5">
                {[
                  { id: "photo", label: "📷 آپلود / عکس" },
                  { id: "svg", label: "🎨 آیکون گرافیکی" },
                  { id: "emoji", label: "🍔 آیکون ایموجی" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setVisualMode(m.id)}
                    className={`chip rounded-xl px-3 py-1.5 text-[11px] font-black ${
                      visualMode === m.id ? "chip-active" : ""
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {visualMode === "photo" && (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFilePick}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary rounded-xl px-4 py-2 text-xs font-black flex items-center gap-1.5"
                  >
                    <Upload size={14} />
                    {imageDataUrl ? "تغییر عکس انتخاب‌شده" : "آپلود عکس از دستگاه"}
                  </button>
                  {(imageDataUrl || imageUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageDataUrl("");
                        setImageUrl("");
                      }}
                      className="chip rounded-xl px-3 py-2 text-xs font-bold text-red-400"
                    >
                      پاک کردن عکس
                    </button>
                  )}
                  <span className="text-[10px] t-soft font-bold">
                    پشتیبانی از JPG و PNG شفاف (پس‌زمینه حذف‌شده حفظ می‌شود)
                  </span>
                </div>

                <div>
                  <span className="text-[11px] font-bold t-soft block mb-1.5">
                    یا انتخاب از تصاویر استودیویی سایت:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {GALLERY_IMAGES.map((g) => {
                      const active = !imageDataUrl && imageUrl === g.url;
                      return (
                        <button
                          key={g.url}
                          type="button"
                          onClick={() => {
                            setImageDataUrl("");
                            setImageUrl(g.url);
                          }}
                          className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                            active
                              ? "border-[var(--red)] bg-[var(--red)]/10"
                              : "border-[var(--line)] bg-[var(--card)] hover:border-[var(--red)]/50"
                          }`}
                        >
                          <img src={g.url} alt={g.label} className="w-12 h-12 object-contain" />
                          <span className="text-[10px] font-bold t-ink">{g.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {visualMode === "svg" && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-60 overflow-y-auto p-0.5">
                {FOOD_ART_PRESETS.map((preset) => {
                  const active = JSON.stringify(selectedArt) === JSON.stringify(preset.art);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedArt(preset.art)}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                        active
                          ? "border-[var(--red)] bg-[var(--red)]/12 ring-1 ring-[var(--red)]"
                          : "border-[var(--line)] bg-[var(--card)] hover:border-[var(--red)]/50"
                      }`}
                    >
                      <ItemArt item={{ art: preset.art }} size={42} />
                      <span className="text-[10px] font-bold t-ink text-center leading-tight">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {visualMode === "emoji" && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {FOOD_ICON_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEmojiIcon(em)}
                      className={`w-10 h-10 rounded-xl border text-xl flex items-center justify-center transition-all ${
                        emojiIcon === em
                          ? "border-[var(--red)] bg-[var(--red)]/15 scale-105"
                          : "border-[var(--line)] bg-[var(--card)] hover:border-[var(--red)]/50"
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold t-soft shrink-0">یا آیکون دلخواه:</label>
                  <input
                    value={emojiIcon}
                    onChange={(e) => setEmojiIcon(e.target.value)}
                    maxLength={10}
                    className="w-28 rounded-xl brd bg-[var(--card)] px-3 py-1.5 text-center text-base font-bold t-ink outline-none focus:border-[var(--red)]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Ingredients & Note */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-black t-ink mb-1">
                مواد تشکیل‌دهنده (با ویرگول یا خط جدید جدا کنید)
              </label>
              <textarea
                rows={2}
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                placeholder="مثلاً: بیف ۱۵۰ گرم، پنیر گودا، بیکن، امریکن سس"
                className="w-full rounded-xl brd bg-[var(--bg-2)] px-3.5 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)] resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-black t-ink mb-1">یادداشت (اختیاری)</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="مثلاً: همراه با نان رومالی تازه"
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                />
              </div>

              <div>
                <label className="block text-xs font-black t-ink mb-1">برچسب ویژه کارت</label>
                <div className="flex gap-2">
                  <select
                    value={badgeType}
                    onChange={(e) => {
                      const t = e.target.value;
                      setBadgeType(t);
                      if (t !== "none" && !badgeLabel) {
                        setBadgeLabel(
                          t === "signature" ? "پیشنهاد سرآشپز" : t === "spicy" ? "تند" : "پرطرفدار"
                        );
                      }
                    }}
                    className="rounded-xl brd bg-[var(--bg-2)] px-2.5 py-2 text-xs font-bold t-ink outline-none"
                  >
                    <option value="none">بدون برچسب</option>
                    <option value="hot">پرفروش / جدید (قرمز)</option>
                    <option value="signature">امضا (استیکر)</option>
                    <option value="spicy">تند (سرمه‌ای)</option>
                  </select>
                  {badgeType !== "none" && (
                    <input
                      value={badgeLabel}
                      onChange={(e) => setBadgeLabel(e.target.value)}
                      placeholder="متن برچسب"
                      className="flex-1 min-w-0 rounded-xl brd bg-[var(--bg-2)] px-2.5 py-2 text-xs font-bold t-ink outline-none"
                    />
                  )}
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-black t-ink mb-1.5">فیلترهای طعم (مودها)</span>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(MOODS).map(([key, m]) => {
                  const selected = moods.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleMood(key)}
                      className={`chip rounded-full px-3 py-1 text-[11px] font-bold ${
                        selected ? "chip-active" : ""
                      }`}
                    >
                      {MOOD_EMOJI[key]} {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-black t-ink">وضعیت نمایش و سفارش محصول</span>
              <button
                type="button"
                onClick={() => setAvailable((v) => !v)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black border ${
                  available
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                    : "bg-red-500/15 text-red-400 border-red-500/40"
                }`}
              >
                {available ? "موجود ✓" : "ناموجود ✕"}
              </button>
            </div>
          </div>

          <div className="flex gap-2.5 pt-2 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost rounded-2xl px-5 py-2.5 text-xs font-black"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex-1 rounded-2xl py-2.5 text-xs font-black flex items-center justify-center gap-1.5"
            >
              <Check size={16} />
              {saving ? "در حال ذخیره..." : isNew ? "افزودن محصول به منو" : "ذخیره تغییرات محصول"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SevenDayChart({ daily }) {
  const [tableView, setTableView] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const maxRev = useMemo(
    () => Math.max(1, ...(daily || []).map((d) => Number(d.revenue) || 0)),
    [daily]
  );
  const peakIdx = useMemo(() => {
    if (!daily?.length) return -1;
    let best = 0;
    daily.forEach((d, i) => {
      if ((d.revenue || 0) > (daily[best].revenue || 0)) best = i;
    });
    return daily[best].revenue > 0 ? best : -1;
  }, [daily]);

  return (
    <div className="pop-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="font-black text-base t-ink">روند فروش ۷ روز اخیر (تومان)</h3>
          <p className="text-xs t-soft font-bold mt-0.5">سفارش‌های لغوشده محاسبه نشده‌اند</p>
        </div>
        <button
          type="button"
          onClick={() => setTableView((v) => !v)}
          className="chip rounded-xl px-3 py-1.5 text-xs font-black flex items-center gap-1.5"
        >
          {tableView ? <BarChart3 size={14} /> : <TableIcon size={14} />}
          <span>{tableView ? "نمای نمودار" : "نمای جدول"}</span>
        </button>
      </div>

      {tableView ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--line)] t-soft">
                <th className="py-2 px-2">تاریخ</th>
                <th className="py-2 px-2">روز</th>
                <th className="py-2 px-2">تعداد سفارش</th>
                <th className="py-2 px-2">فروش (تومان)</th>
              </tr>
            </thead>
            <tbody>
              {(daily || []).map((d) => (
                <tr key={d.key} className="border-b border-[var(--line)]/60 font-bold t-ink">
                  <td className="py-2 px-2" dir="ltr">{d.key}</td>
                  <td className="py-2 px-2">{d.label}</td>
                  <td className="py-2 px-2">{faNum(d.count)}</td>
                  <td className="py-2 px-2">{priceLabel(d.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative pt-8 pb-2">
          {/* Recessive baseline and gridlines */}
          <div className="h-44 flex items-end justify-between gap-2 sm:gap-4 border-b border-[var(--line)] relative">
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-[var(--line)]/50 pointer-events-none" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--line)]/50 pointer-events-none" />

            {(daily || []).map((d, idx) => {
              const pct = d.revenue > 0 ? Math.max(6, Math.round((d.revenue / maxRev) * 100)) : 2;
              const isHovered = hoveredIdx === idx;
              const isPeak = idx === peakIdx;
              return (
                <div
                  key={d.key}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(isHovered ? null : idx)}
                  className="flex-1 h-full flex flex-col justify-end items-center relative cursor-pointer group"
                >
                  {(isHovered || isPeak) && (
                    <div
                      className={`absolute -top-8 z-20 px-2 py-1 rounded-lg text-[10px] font-black whitespace-nowrap border shadow-md pointer-events-none ${
                        isHovered
                          ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--line)]"
                          : "bg-[var(--card)] t-ink border-[var(--line)]"
                      }`}
                    >
                      {faNum(Math.round((d.revenue || 0) / 1000))} هزار ({faNum(d.count)} سفارش)
                    </div>
                  )}
                  <div
                    className="w-full max-w-[38px] rounded-t transition-all duration-300"
                    style={{
                      height: `${pct}%`,
                      background: d.revenue > 0 ? "var(--red)" : "var(--line)",
                      opacity: hoveredIdx !== null && !isHovered ? 0.55 : 1,
                    }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 sm:gap-4 pt-2">
            {(daily || []).map((d) => (
              <div key={d.key} className="flex-1 text-center text-[11px] font-bold t-soft truncate">
                {d.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPanel({ onExitAdmin }) {
  const { playSound, liveMenu, addons, refreshBootstrap, settings } = useStore();

  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState("orders");
  const [sseConnected, setSseConnected] = useState(false);
  const [alertAudioEnabled, setAlertAudioEnabled] = useState(true);
  const [newOrderToast, setNewOrderToast] = useState("");
  const [adminError, setAdminError] = useState("");

  // Orders state
  const [orders, setOrders] = useState([]);
  const [orderFilter, setOrderFilter] = useState("active");
  const [branchFilter, setBranchFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [busyOrderId, setBusyOrderId] = useState("");
  const [rejectingId, setRejectingId] = useState("");
  const [rejectReason, setRejectReason] = useState("فیش واریزی خوانا یا مطابق با مبلغ نیست");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [receiptLightbox, setReceiptLightbox] = useState(null);
  const [printingOrder, setPrintingOrder] = useState(null);

  // Stats state
  const [stats, setStats] = useState(null);

  // Menu editor local drafts & modal
  const [menuCategory, setMenuCategory] = useState("burgers");
  const [priceDrafts, setPriceDrafts] = useState({});
  const [menuMsg, setMenuMsg] = useState("");
  const [confirmMenuReset, setConfirmMenuReset] = useState(false);
  const [editorState, setEditorState] = useState(null); // null | { mode: "create" | "edit", item?: object }
  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState("");
  const [addonsDraft, setAddonsDraft] = useState([]);
  const [addonsBusy, setAddonsBusy] = useState(false);
  const [newAddonName, setNewAddonName] = useState("");
  const [newAddonPrice, setNewAddonPrice] = useState("");
  const [newAddonCategory, setNewAddonCategory] = useState("toppings");

  // Settings form
  const [settingsForm, setSettingsForm] = useState({});
  const [settingsMsg, setSettingsMsg] = useState("");
  const [settingsBusy, setSettingsBusy] = useState(false);

  // PIN management
  const [mustChangePin, setMustChangePin] = useState(false);
  const [pinForm, setPinForm] = useState({ currentPin: "", newPin: "" });
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState("");
  const [setupPin, setSetupPin] = useState("");
  const [setupPin2, setSetupPin2] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState("");

  const alertRef = useRef(alertAudioEnabled);
  alertRef.current = alertAudioEnabled;

  // Check session on mount
  useEffect(() => {
    adminMeApi()
      .then((res) => {
        setAuthenticated(Boolean(res.authenticated));
        setMustChangePin(Boolean(res.mustChangePin));
      })
      .catch(() => {
        setAuthenticated(false);
        setMustChangePin(false);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    setAddonsDraft(Array.isArray(addons) ? addons.map((a) => ({ ...a })) : []);
  }, [addons]);

  useEffect(() => {
    setSettingsForm({
      cardNumber: settings.cardNumber || "",
      cardOwner: settings.cardOwner || "",
      bankName: settings.bankName || "",
      deliveryFee: settings.deliveryFee ?? 45000,
      freeDeliveryThreshold: settings.freeDeliveryThreshold ?? 0,
      estimatedPrepMinutes: settings.estimatedPrepMinutes ?? 25,
      openHour: settings.hours?.open ?? BRAND.hours.open,
      closeHour: settings.hours?.close ?? BRAND.hours.close,
      acceptingOrders: settings.acceptingOrders !== false,
      allowPayAtLocation: settings.allowPayAtLocation !== false,
      onlinePaymentEnabled: Boolean(settings.onlinePaymentEnabled),
      gatewayProvider: settings.gatewayProvider || "",
      storeOpenOverride: settings.storeOpenOverride || "auto",
    });
  }, [settings]);

  const handleAdminError = useCallback((err) => {
    if (err?.status === 401) {
      setAuthenticated(false);
      setMustChangePin(false);
      return;
    }
    if (err?.status === 403 && err.code === "PIN_CHANGE_REQUIRED") {
      setMustChangePin(true);
      return;
    }
    setAdminError(err?.message || "خطا در ارتباط با سرور");
    setTimeout(() => setAdminError(""), 5000);
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const data = await adminOrdersApi();
      setOrders(data.orders || []);
    } catch (err) {
      handleAdminError(err);
    }
  }, [handleAdminError]);

  const loadStats = useCallback(async () => {
    try {
      const data = await adminStatsApi();
      setStats(data);
    } catch (err) {
      handleAdminError(err);
    }
  }, [handleAdminError]);

  // Load data & open SSE live stream when authenticated
  useEffect(() => {
    if (!authenticated || mustChangePin) {
      setSseConnected(false);
      return;
    }
    loadOrders();
    loadStats();

    const evtSource = new EventSource("/api/admin/events", { withCredentials: true });

    evtSource.onopen = () => setSseConnected(true);
    evtSource.addEventListener("hello", () => setSseConnected(true));
    evtSource.addEventListener("order:created", (e) => {
      loadOrders();
      loadStats();
      try {
        const parsed = JSON.parse(e.data);
        setNewOrderToast(`سفارش جدید #${parsed.order?.orderCode || ""} ثبت شد!`);
        setTimeout(() => setNewOrderToast(""), 6000);
      } catch {
        setNewOrderToast("سفارش جدید ثبت شد!");
      }
      if (alertRef.current) {
        playSound("bellForce");
      }
    });
    evtSource.addEventListener("order:updated", () => {
      loadOrders();
      loadStats();
    });
    evtSource.addEventListener("order:deleted", () => {
      loadOrders();
      loadStats();
    });
    evtSource.addEventListener("menu:updated", () => {
      refreshBootstrap();
    });
    evtSource.addEventListener("settings:updated", () => {
      refreshBootstrap();
    });

    evtSource.onerror = () => setSseConnected(false);

    return () => {
      evtSource.close();
      setSseConnected(false);
    };
  }, [authenticated, mustChangePin, loadOrders, loadStats, playSound, refreshBootstrap]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const res = await adminLoginApi(pin);
      setAuthenticated(true);
      setMustChangePin(Boolean(res?.mustChangePin));
      setPin("");
      playSound("pop");
    } catch (err) {
      setLoginError(err.message || "رمز نادرست است");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminLogoutApi();
    } catch {
      /* ignore */
    }
    setAuthenticated(false);
    setMustChangePin(false);
    setPinForm({ currentPin: "", newPin: "" });
    setPinMsg("");
  };

  const patchOrder = async (id, payload) => {
    setBusyOrderId(id);
    try {
      await adminPatchOrderApi(id, payload);
      await loadOrders();
      await loadStats();
      playSound("pop");
    } catch (err) {
      handleAdminError(err);
    } finally {
      setBusyOrderId("");
    }
  };

  const handleDeleteOrder = async (id) => {
    setBusyOrderId(id);
    try {
      await adminDeleteOrderApi(id);
      setConfirmDeleteId("");
      await loadOrders();
      await loadStats();
    } catch (err) {
      handleAdminError(err);
    } finally {
      setBusyOrderId("");
    }
  };

  const handlePrintOrder = (order) => {
    setPrintingOrder(order);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handleToggleItemStock = async (item) => {
    try {
      await adminUpdateMenuApi({
        itemId: item.id,
        available: item.available === false,
      });
      await refreshBootstrap();
      playSound("pop");
      setMenuMsg(`وضعیت «${item.name}» بروزرسانی شد.`);
      setTimeout(() => setMenuMsg(""), 2500);
    } catch (err) {
      handleAdminError(err);
    }
  };

  const handleSaveItemPrice = async (item) => {
    const draft = priceDrafts[item.id] || {};
    const price = draft.price !== undefined ? digitsToNumber(draft.price) : item.price;
    if (!price || price <= 0) {
      handleAdminError(Object.assign(new Error("قیمت وارد‌شده معتبر نیست."), { status: 400 }));
      return;
    }

    let doublePrice;
    if (item.doublePrice != null) {
      doublePrice =
        draft.doublePrice !== undefined ? digitsToNumber(draft.doublePrice) : item.doublePrice;
      if (draft.doublePrice !== undefined && (!doublePrice || doublePrice <= 0)) {
        handleAdminError(
          Object.assign(new Error("قیمت دبل وارد‌شده معتبر نیست."), { status: 400 })
        );
        return;
      }
    }

    try {
      await adminUpdateMenuApi({
        itemId: item.id,
        price,
        ...(doublePrice !== undefined ? { doublePrice } : {}),
      });
      await refreshBootstrap();
      playSound("pop");
      setMenuMsg(`قیمت «${item.name}» ذخیره شد.`);
      setTimeout(() => setMenuMsg(""), 2500);
    } catch (err) {
      handleAdminError(err);
    }
  };

  const handleResetMenu = async () => {
    try {
      await adminUpdateMenuApi({ reset: true });
      setPriceDrafts({});
      setConfirmMenuReset(false);
      await refreshBootstrap();
      setMenuMsg("همه تغییرات قیمت و تصویر منوی پایه به حالت اولیه بازگشت.");
      setTimeout(() => setMenuMsg(""), 3000);
    } catch (err) {
      handleAdminError(err);
    }
  };

  const handleDeleteCustomItem = async (id) => {
    try {
      await adminDeleteMenuItemApi(id);
      setConfirmDeleteItemId("");
      await refreshBootstrap();
      playSound("drop");
      setMenuMsg("محصول سفارشی از منو حذف شد.");
      setTimeout(() => setMenuMsg(""), 2500);
    } catch (err) {
      handleAdminError(err);
    }
  };

  const handleSaveAddons = async (nextList) => {
    setAddonsBusy(true);
    try {
      await adminUpdateAddonsApi(nextList);
      await refreshBootstrap();
      playSound("pop");
      setMenuMsg("لیست افزودنی‌های برگر ذخیره شد ✓");
      setTimeout(() => setMenuMsg(""), 2500);
    } catch (err) {
      handleAdminError(err);
    } finally {
      setAddonsBusy(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsBusy(true);
    setSettingsMsg("");
    try {
      await adminUpdateSettingsApi({
        ...settingsForm,
        deliveryFee: digitsToNumber(settingsForm.deliveryFee),
        freeDeliveryThreshold: digitsToNumber(settingsForm.freeDeliveryThreshold),
        estimatedPrepMinutes: digitsToNumber(settingsForm.estimatedPrepMinutes) || 25,
        hours: {
          open: Math.min(24, Math.max(0, digitsToNumber(settingsForm.openHour))),
          close: Math.min(24, Math.max(0, digitsToNumber(settingsForm.closeHour) || 24)),
        },
      });
      await refreshBootstrap();
      playSound("pop");
      setSettingsMsg("تنظیمات با موفقیت ذخیره شد ✓");
    } catch (err) {
      setSettingsMsg(err.message);
    } finally {
      setSettingsBusy(false);
    }
  };

  const handleChangePin = async () => {
    setPinMsg("");
    if (!pinForm.currentPin.trim() || !pinForm.newPin.trim()) {
      setPinMsg("رمز فعلی و رمز جدید را وارد کنید.");
      return;
    }
    setPinBusy(true);
    try {
      await adminChangePinApi({
        currentPin: pinForm.currentPin,
        newPin: pinForm.newPin,
      });
      setPinForm({ currentPin: "", newPin: "" });
      playSound("bellForce");
      setPinMsg("رمز عبور تغییر کرد ✓");
      setTimeout(() => setPinMsg(""), 4000);
    } catch (err) {
      if (err?.status === 401) {
        setAuthenticated(false);
        return;
      }
      setPinMsg(err.message || "خطا در تغییر رمز");
    } finally {
      setPinBusy(false);
    }
  };

  const handleSetInitialPin = async (e) => {
    e.preventDefault();
    setSetupError("");
    if (setupPin.trim().length < 4) {
      setSetupError("رمز جدید باید حداقل ۴ کاراکتر باشد.");
      return;
    }
    if (setupPin !== setupPin2) {
      setSetupError("تکرار رمز با رمز جدید یکسان نیست.");
      return;
    }
    setSetupBusy(true);
    try {
      await adminChangePinApi({ newPin: setupPin });
      setMustChangePin(false);
      setSetupPin("");
      setSetupPin2("");
      playSound("bellForce");
    } catch (err) {
      if (err?.status === 401) {
        setAuthenticated(false);
        return;
      }
      setSetupError(err.message || "خطا در تعیین رمز");
    } finally {
      setSetupBusy(false);
    }
  };

  const counts = useMemo(() => {
    const pendingPay = orders.filter(
      (o) => o.paymentStatus === "pending_verification" && o.status !== "cancelled"
    ).length;
    const active = orders.filter((o) => !["completed", "cancelled"].includes(o.status)).length;
    return { pendingPay, active, all: orders.length };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (branchFilter !== "all" && (o.branchId || "central") !== branchFilter) {
        return false;
      }
      if (orderFilter === "pending_pay") {
        if (!(o.paymentStatus === "pending_verification" && o.status !== "cancelled")) return false;
      } else if (orderFilter === "active") {
        if (["completed", "cancelled"].includes(o.status)) return false;
      } else if (orderFilter === "kitchen") {
        if (!["confirmed", "preparing", "ready"].includes(o.status)) return false;
      } else if (orderFilter === "done") {
        if (!["completed", "cancelled"].includes(o.status)) return false;
      }

      if (orderSearch.trim()) {
        const q = normalizeDigits(orderSearch.trim().toLowerCase());
        const hay = `${o.orderCode} ${o.customerName} ${o.customerPhone} ${o.tableNumber} ${o.address} ${o.branchName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderFilter, branchFilter, orderSearch]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-app flex items-center justify-center p-4">
        <p className="font-black t-ink text-sm">در حال بررسی دسترسی...</p>
      </div>
    );
  }

  /* ==================== LOGIN SCREEN ==================== */
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-app flex items-center justify-center p-4">
        <div className="pop-card w-full max-w-sm p-6 sm:p-8 space-y-5 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[var(--red)]/15 border border-[var(--red)]/40 mx-auto flex items-center justify-center">
            <Lock size={28} className="t-red" />
          </div>
          <div>
            <h1 className="font-black text-xl t-ink">پنل مدیریت طهرونی برگر</h1>
            <p className="text-xs t-soft font-bold mt-1">
              برای مشاهده سفارش‌های زنده و تایید فیش‌ها رمز عبور ادمین را وارد کنید.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3 text-right">
            <input
              type="password"
              inputMode="text"
              dir="ltr"
              autoFocus
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={pin}
              onChange={(e) => setPin(normalizeDigits(e.target.value))}
              placeholder="رمز عبور"
              className="w-full rounded-2xl brd bg-[var(--bg-2)] px-4 py-3 text-center font-black text-lg tracking-[0.12em] t-ink outline-none focus:border-[var(--red)]"
            />
            {loginError && (
              <p className="text-xs font-bold text-red-400 text-center">{loginError}</p>
            )}
            <button
              type="submit"
              disabled={loginBusy || !pin.trim()}
              className="btn-primary w-full rounded-2xl py-3 font-black text-sm"
            >
              {loginBusy ? "در حال ورود..." : "ورود به پنل ادمین"}
            </button>
          </form>

          <button
            type="button"
            onClick={onExitAdmin}
            className="text-xs font-bold t-soft hover:t-ink inline-flex items-center gap-1"
          >
            <Home size={14} />
            بازگشت به منوی سایت
          </button>
        </div>
      </div>
    );
  }

  /* ==================== FORCED PIN SETUP ==================== */
  if (mustChangePin) {
    return (
      <div className="min-h-screen bg-app flex items-center justify-center p-4">
        <div className="pop-card w-full max-w-sm p-6 sm:p-8 space-y-5 text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 mx-auto flex items-center justify-center">
            <Lock size={28} className="text-amber-400" />
          </div>
          <div>
            <h1 className="text-lg font-black t-ink">یک رمز عبور جدید بسازید</h1>
            <p className="text-xs t-soft mt-2 leading-6">
              رمز فعلی موقت است و فقط برای ورود اولیه کار می‌کند. برای ادامه، رمز جدیدی با حداقل ۴
              کاراکتر و نه ترکیب‌های ساده مثل ۱۲۳۴ انتخاب کنید.
            </p>
          </div>

          <form onSubmit={handleSetInitialPin} className="space-y-3">
            <input
              type="password"
              dir="ltr"
              autoFocus
              value={setupPin}
              onChange={(e) => setSetupPin(e.target.value)}
              placeholder="رمز جدید"
              className="w-full rounded-2xl brd bg-[var(--bg-2)] px-4 py-3 text-center font-black text-base tracking-widest text-[var(--ink)] outline-none focus:border-[var(--red)]"
            />
            <input
              type="password"
              dir="ltr"
              value={setupPin2}
              onChange={(e) => setSetupPin2(e.target.value)}
              placeholder="تکرار رمز جدید"
              className="w-full rounded-2xl brd bg-[var(--bg-2)] px-4 py-3 text-center font-black text-base tracking-widest text-[var(--ink)] outline-none focus:border-[var(--red)]"
            />
            {setupError && (
              <p className="text-xs font-bold text-red-400 text-center">{setupError}</p>
            )}
            <button
              type="submit"
              disabled={setupBusy || !setupPin || !setupPin2}
              className="btn-primary w-full rounded-2xl py-3 font-black text-sm"
            >
              {setupBusy ? "در حال ذخیره..." : "ذخیره رمز و ورود"}
            </button>
          </form>

          <button
            type="button"
            onClick={handleLogout}
            className="text-xs font-bold text-[var(--ink-soft)] hover:text-[var(--ink)] inline-flex items-center gap-1"
          >
            <LogOut size={14} />
            خروج
          </button>
        </div>
      </div>
    );
  }

  /* ==================== AUTHENTICATED ADMIN DASHBOARD ==================== */
  return (
    <div className="min-h-screen bg-app pb-16">
      <PrintReceiptSheet order={printingOrder} />

      {/* Top Sticky Admin Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)]/92 backdrop-blur-md no-print">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <img src="/logo.webp" alt="طهرونی برگر" className="w-10 h-10 rounded-full object-cover" />
            <div>
              <h1 className="font-black text-base sm:text-lg t-ink leading-tight">
                پنل مدیریت <span className="t-red">طهرونی برگر</span>
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    sseConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                  }`}
                />
                <span className="t-soft">
                  {sseConnected ? "متصل و زنده (بروزرسانی خودکار)" : "در حال برقراری اتصال زنده..."}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !alertAudioEnabled;
                setAlertAudioEnabled(next);
                if (next) playSound("bellForce");
              }}
              className={`chip rounded-xl px-3 py-2 text-xs font-black flex items-center gap-1.5 ${
                alertAudioEnabled ? "border-emerald-500/40" : "opacity-65"
              }`}
              title="فعال/غیرفعال کردن زنگ سفارش جدید"
            >
              {alertAudioEnabled ? <Bell size={15} className="text-emerald-400" /> : <BellOff size={15} />}
              <span className="hidden sm:inline">
                {alertAudioEnabled ? "صدای زنگ فعال" : "زنگ خاموش"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => playSound("bellForce")}
              className="chip rounded-xl px-2.5 py-2 text-xs font-bold hidden md:flex items-center gap-1"
              title="تست زنگ آشپزخانه"
            >
              <Volume2 size={14} />
              تست صدا
            </button>

            <button
              type="button"
              onClick={onExitAdmin}
              className="chip rounded-xl px-3 py-2 text-xs font-black flex items-center gap-1.5"
            >
              <Home size={15} />
              <span className="hidden sm:inline">مشاهده سایت</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="chip rounded-xl px-3 py-2 text-xs font-black text-red-400 flex items-center gap-1.5"
            >
              <LogOut size={15} />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            {
              id: "orders",
              label: "سفارش‌های زنده",
              icon: Flame,
              badge: counts.active,
            },
            { id: "stats", label: "آمار و گزارش فروش", icon: BarChart3 },
            { id: "menu", label: "مدیریت منو و قیمت", icon: Utensils },
            { id: "settings", label: "تنظیمات کارت و فروشگاه", icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 transition-all border ${
                  active
                    ? "bg-[var(--red)] text-white border-[var(--red)] shadow-md"
                    : "bg-[var(--card)] t-soft border-[var(--line)] hover:t-ink"
                }`}
              >
                <Icon size={15} />
                <span>{t.label}</span>
                {t.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      active ? "bg-white text-[var(--red)]" : "bg-[var(--red)] text-white"
                    }`}
                  >
                    {faNum(t.badge)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* New Order Banner */}
      {newOrderToast && (
        <div className="max-w-7xl mx-auto px-4 pt-4 no-print">
          <div className="rounded-2xl bg-emerald-500/20 border-2 border-emerald-500 p-3.5 flex items-center justify-between gap-2 text-emerald-300 font-black text-sm animate-pulse">
            <span className="flex items-center gap-2">
              <Bell size={18} />
              {newOrderToast}
            </span>
            <button onClick={() => setNewOrderToast("")} className="p-1">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {adminError && (
        <div className="max-w-7xl mx-auto px-4 pt-4 no-print">
          <div className="rounded-2xl bg-red-500/20 border border-red-500/50 p-3 flex items-center justify-between gap-2 text-red-300 font-black text-xs">
            <span className="flex items-center gap-2">
              <AlertCircle size={16} />
              {adminError}
            </span>
            <button onClick={() => setAdminError("")} className="p-1">
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 pt-5 space-y-5 no-print">
        {/* ==================== TAB 1: LIVE ORDERS ==================== */}
        {tab === "orders" && (
          <div className="space-y-4">
            {/* Filters + Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {[
                  { id: "active", label: `فعال‌ها (${faNum(counts.active)})` },
                  {
                    id: "pending_pay",
                    label: `در انتظار تایید فیش (${faNum(counts.pendingPay)})`,
                    highlight: counts.pendingPay > 0,
                  },
                  { id: "kitchen", label: "آشپزخانه و آماده" },
                  { id: "done", label: "تحویل / لغوشده" },
                  { id: "all", label: `همه (${faNum(counts.all)})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id)}
                    className={`chip rounded-full px-3.5 py-1.5 text-xs font-black shrink-0 ${
                      orderFilter === f.id
                        ? "chip-active"
                        : f.highlight
                        ? "border-amber-400 text-amber-400"
                        : ""
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1 bg-[var(--card)] border border-[var(--line)] rounded-xl p-1">
                  {[
                    { id: "all", label: "همه شعب" },
                    ...BRANCHES.map((b) => ({ id: b.id, label: b.shortName })),
                  ].map((bf) => (
                    <button
                      key={bf.id}
                      type="button"
                      onClick={() => setBranchFilter(bf.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                        branchFilter === bf.id
                          ? "bg-[var(--red)] text-white"
                          : "t-soft hover:t-ink"
                      }`}
                    >
                      {bf.label}
                    </button>
                  ))}
                </div>
                <div className="relative flex-1 sm:w-56">
                  <Search size={15} className="absolute top-1/2 right-3 -translate-y-1/2 t-soft" />
                  <input
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="جستجوی کد، نام، موبایل، میز..."
                    className="w-full rounded-xl brd bg-[var(--card)] pr-9 pl-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadOrders}
                  className="chip rounded-xl p-2"
                  title="بروزرسانی"
                >
                  <RefreshCw size={16} />
                </button>
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="pop-card p-12 text-center">
                <span className="text-5xl block mb-3">🧾</span>
                <p className="font-black text-base t-ink">سفارشی در این بخش نیست</p>
                <p className="text-xs t-soft mt-1">
                  به محض ثبت سفارش جدید از سایت، با صدای زنگ همین‌جا ظاهر می‌شود.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.confirmed;
                  const typeMeta = ORDER_TYPE_META[order.orderType] || ORDER_TYPE_META.dine_in;
                  const payMeta =
                    PAYMENT_STATUS_META[order.paymentStatus] || PAYMENT_STATUS_META.pending_verification;
                  const isBusy = busyOrderId === order.id;

                  return (
                    <div
                      key={order.id}
                      className={`pop-card p-4 sm:p-5 space-y-3.5 ${
                        order.paymentStatus === "pending_verification" && order.status !== "cancelled"
                          ? "ring-2 ring-amber-400/60"
                          : ""
                      }`}
                    >
                      {/* Card Top */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-lg t-ink" dir="ltr">
                              #{order.orderCode}
                            </span>
                            <span
                              className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.emoji} {typeMeta.label}
                              {order.tableNumber ? ` • میز ${faNum(order.tableNumber)}` : ""}
                            </span>
                            <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-[var(--bg-2)] border border-[var(--line)] t-ink">
                              {order.branchName || getBranchById(order.branchId).shortName}
                            </span>
                            <span
                              className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <p className="text-[11px] t-soft font-bold mt-1 flex items-center gap-1">
                            <Clock size={12} />
                            {timeAgoFa(order.createdAt)} • ساعت {formatTimeFa(order.createdAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePrintOrder(order)}
                            className="chip rounded-xl px-2.5 py-1.5 text-xs font-black flex items-center gap-1"
                            title="چاپ فیش"
                          >
                            <Printer size={14} />
                            <span className="hidden sm:inline">چاپ</span>
                          </button>

                          {confirmDeleteId === order.id ? (
                            <div className="flex items-center gap-1 bg-red-500/15 border border-red-500/40 rounded-xl px-2 py-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteOrder(order.id)}
                                className="text-[11px] font-black text-red-400"
                              >
                                حذف قطعی
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId("")}
                                className="text-[11px] t-soft font-bold mr-1"
                              >
                                لغو
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(order.id)}
                              className="chip rounded-xl p-1.5 t-soft hover:text-red-400"
                              title="حذف سفارش"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Customer Info */}
                      <div className="bg-[var(--bg-2)] rounded-xl p-3 border border-[var(--line)] text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-black t-ink">
                            {order.customerName || (order.tableNumber ? `مشتری میز ${faNum(order.tableNumber)}` : "مشتری حضوری")}
                          </span>
                          {order.customerPhone && (
                            <a
                              href={`tel:${order.customerPhone}`}
                              dir="ltr"
                              className="font-black t-red flex items-center gap-1 hover:underline"
                            >
                              <Phone size={12} />
                              {order.customerPhone}
                            </a>
                          )}
                        </div>
                        {order.pickupTime && order.orderType === "pickup" && (
                          <p className="t-soft font-bold">زمان مراجعه: {order.pickupTime}</p>
                        )}
                        {order.address && order.orderType === "delivery" && (
                          <p className="t-ink font-bold flex items-start gap-1">
                            <MapPin size={13} className="t-red shrink-0 mt-0.5" />
                            <span>{order.address}</span>
                          </p>
                        )}
                      </div>

                      {/* Order Items */}
                      <div className="space-y-1.5">
                        {(order.items || []).map((line, i) => (
                          <div key={i} className="space-y-0.5">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="t-ink">
                                {line.name} <span className="t-red font-black">× {faNum(line.qty)}</span>
                              </span>
                              <span className="t-soft">{priceLabel(line.lineTotal)}</span>
                            </div>
                            {Array.isArray(line.addons) && line.addons.length > 0 && (
                              <p className="text-[11px] font-bold t-soft pr-2">
                                + افزودنی: {line.addons.map((a) => a.name).join("، ")}
                              </p>
                            )}
                          </div>
                        ))}
                        {order.deliveryFee > 0 && (
                          <div className="flex items-center justify-between text-xs font-bold t-soft">
                            <span>هزینه پیک</span>
                            <span>{priceLabel(order.deliveryFee)}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between text-sm font-black pt-1.5 border-t border-[var(--line)]">
                          <span className="t-ink">جمع کل:</span>
                          <span className="t-red">{priceLabel(order.total)}</span>
                        </div>
                      </div>

                      {order.notes && (
                        <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3 py-2 text-xs font-bold text-amber-300">
                          توضیحات آشپزخانه: {order.notes}
                        </div>
                      )}

                      {/* Payment / Receipt Verification Box */}
                      <div className="rounded-xl bg-[var(--bg-2)] border border-[var(--line)] p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <CreditCard size={14} className="t-red" />
                            <span className={`text-[11px] font-black px-2 py-0.5 rounded-lg border ${payMeta.badgeClass}`}>
                              {payMeta.label}
                            </span>
                          </div>
                          {order.receiptRefCode && (
                            <span className="text-xs font-black t-ink" dir="ltr">
                              کد پیگیری/کارت: {order.receiptRefCode}
                            </span>
                          )}
                        </div>

                        {order.receiptImageUrl && (
                          <button
                            type="button"
                            onClick={() => setReceiptLightbox(order.receiptImageUrl)}
                            className="flex items-center gap-3 w-full text-right p-2 rounded-xl bg-[var(--card)] border border-[var(--line)] hover:border-[var(--red)] transition-colors"
                          >
                            <img
                              src={order.receiptImageUrl}
                              alt="فیش واریزی"
                              className="w-12 h-12 rounded-lg object-cover shrink-0"
                            />
                            <div className="flex-1">
                              <span className="text-xs font-black t-ink flex items-center gap-1">
                                <Eye size={14} className="t-red" />
                                مشاهده تصویر بزرگ فیش واریزی
                              </span>
                              <span className="text-[11px] t-soft font-bold block">
                                کلیک کنید تا جزئیات تراکنش بررسی شود
                              </span>
                            </div>
                          </button>
                        )}

                        {order.paymentMethod === "card_to_card" &&
                          order.paymentStatus === "pending_verification" &&
                          order.status !== "cancelled" && (
                            <div className="space-y-2">
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => patchOrder(order.id, { action: "approve_receipt" })}
                                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5"
                                >
                                  <CheckCircle2 size={15} />
                                  تایید فیش و ارسال به آشپزخانه
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setRejectingId(rejectingId === order.id ? "" : order.id)
                                  }
                                  className="px-3 py-2 rounded-xl bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-black"
                                >
                                  رد فیش
                                </button>
                              </div>

                              {rejectingId === order.id && (
                                <div className="flex gap-2 pt-1">
                                  <input
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    placeholder="دلیل رد فیش..."
                                    className="flex-1 rounded-xl brd bg-[var(--card)] px-3 py-1.5 text-xs font-bold t-ink outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      patchOrder(order.id, {
                                        action: "reject_receipt",
                                        reason: rejectReason,
                                      });
                                      setRejectingId("");
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-black"
                                  >
                                    ثبت رد
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                      </div>

                      {/* Status Pipeline Buttons */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {[
                          { id: "confirmed", label: "تایید شده" },
                          { id: "preparing", label: "🔥 در حال پخت" },
                          {
                            id: "ready",
                            label: order.orderType === "delivery" ? "🛵 ارسال پیک" : "📦 آماده تحویل",
                          },
                          { id: "completed", label: "✅ تحویل شد" },
                          { id: "cancelled", label: "لغو" },
                        ].map((st) => {
                          const current = order.status === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              disabled={isBusy || current}
                              onClick={() => patchOrder(order.id, { status: st.id })}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border transition-all ${
                                current
                                  ? st.id === "cancelled"
                                    ? "bg-red-600 text-white border-red-500"
                                    : "bg-[var(--red)] text-white border-[var(--red)]"
                                  : "bg-[var(--card)] t-soft border-[var(--line)] hover:t-ink"
                              }`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: SALES ANALYTICS ==================== */}
        {tab === "stats" && !stats && (
          <div className="pop-card p-10 text-center text-xs t-soft font-bold">
            در حال دریافت گزارش فروش...
          </div>
        )}
        {tab === "stats" && stats && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                { label: "فروش امروز", value: priceLabel(stats.todayRevenue) },
                { label: "سفارش‌های امروز", value: `${faNum(stats.todayOrders)} سفارش` },
                { label: "میانگین فاکتور کل", value: priceLabel(stats.avgOrderValue) },
                {
                  label: "کل فروش ثبت‌شده",
                  value: priceLabel(stats.totalRevenue),
                  sub: `${faNum(stats.totalOrders)} سفارش موفق`,
                },
              ].map((tile, i) => (
                <div key={i} className="pop-card p-4 sm:p-5">
                  <span className="text-xs font-bold t-soft block">{tile.label}</span>
                  <strong className="text-lg sm:text-xl font-black t-ink mt-1 block">
                    {tile.value}
                  </strong>
                  {tile.sub && <span className="text-[11px] t-soft font-bold">{tile.sub}</span>}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <SevenDayChart daily={stats.daily} />
              </div>

              <div className="pop-card p-5 space-y-4">
                <h3 className="font-black text-base t-ink">پرفروش‌ترین آیتم‌ها</h3>
                {(!stats.topItems || stats.topItems.length === 0) ? (
                  <p className="text-xs t-soft font-bold">هنوز فروشی ثبت نشده است.</p>
                ) : (
                  <div className="space-y-3">
                    {stats.topItems.map((it, idx) => {
                      const maxQty = stats.topItems[0]?.qty || 1;
                      const pct = Math.max(10, Math.round((it.qty / maxQty) * 100));
                      return (
                        <div key={it.name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="t-ink truncate">
                              {faNum(idx + 1)}. {it.name}
                            </span>
                            <span className="t-soft shrink-0">{faNum(it.qty)} عدد</span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--bg-2)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--red)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-3 border-t border-[var(--line)] space-y-2">
                  <h4 className="text-xs font-black t-ink">سهم روش‌های تحویل</h4>
                  <div className="flex items-center justify-between text-xs font-bold t-soft">
                    <span>🍽️ سالن: {faNum(stats.byType?.dine_in || 0)}</span>
                    <span>🛍️ بیرون‌بر: {faNum(stats.byType?.pickup || 0)}</span>
                    <span>🛵 پیک: {faNum(stats.byType?.delivery || 0)}</span>
                  </div>
                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-xs font-bold t-soft">
                    <span>شعبه مرکزی: {faNum(stats.byBranch?.central || 0)}</span>
                    <span>شعبه اکسپرس: {faNum(stats.byBranch?.express || 0)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: LIVE MENU & STOCK EDITOR ==================== */}
        {tab === "menu" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {Object.values(liveMenu).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMenuCategory(c.id)}
                    className={`chip rounded-full px-4 py-2 text-xs font-black ${
                      menuCategory === c.id ? "chip-active" : ""
                    }`}
                  >
                    {c.label} ({faNum(c.items.length)})
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setEditorState({ mode: "create" })}
                  className="btn-primary rounded-xl px-4 py-2 text-xs font-black flex items-center gap-1.5 shadow-md"
                >
                  <Plus size={16} />
                  افزودن محصول جدید
                </button>

                {confirmMenuReset ? (
                  <div className="flex items-center gap-2 bg-red-500/15 border border-red-500/40 rounded-xl px-3 py-1.5">
                    <span className="text-xs font-bold text-red-400">تغییرات منوی پایه بازنشانی شود؟</span>
                    <button
                      type="button"
                      onClick={handleResetMenu}
                      className="text-xs font-black text-white bg-red-600 px-2.5 py-1 rounded-lg"
                    >
                      بله
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmMenuReset(false)}
                      className="text-xs font-bold t-soft"
                    >
                      خیر
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmMenuReset(true)}
                    className="chip rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5"
                  >
                    <RotateCcw size={14} />
                    بازنشانی منوی پایه
                  </button>
                )}
              </div>
            </div>

            {menuMsg && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-black text-emerald-400">
                {menuMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(liveMenu[menuCategory]?.items || []).map((item) => {
                const draft = priceDrafts[item.id] || {};
                const available = item.available !== false;
                return (
                  <div
                    key={item.id}
                    className={`pop-card p-4 space-y-3 ${!available ? "opacity-65" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-14 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] flex items-center justify-center shrink-0 overflow-hidden">
                          <ItemArt item={item} size={48} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-black text-sm t-ink truncate">{item.name}</h4>
                            {item.isCustom && (
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-400 border border-purple-500/30">
                                جدید
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] t-soft font-bold block mt-0.5">
                            قیمت فعلی: {priceLabel(item.price)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleItemStock(item)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                            available
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                              : "bg-red-500/15 text-red-400 border-red-500/40"
                          }`}
                        >
                          {available ? "موجود ✓" : "ناموجود ✕"}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[110px]">
                        <label className="text-[10px] font-bold t-soft block mb-1">
                          قیمت پایه (تومان)
                        </label>
                        <input
                          inputMode="numeric"
                          dir="ltr"
                          value={draft.price ?? item.price}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [item.id]: { ...prev[item.id], price: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-1.5 text-xs font-black t-ink outline-none"
                        />
                      </div>

                      {item.doublePrice != null && (
                        <div className="flex-1 min-w-[110px]">
                          <label className="text-[10px] font-bold t-soft block mb-1">
                            قیمت دبل (تومان)
                          </label>
                          <input
                            inputMode="numeric"
                            dir="ltr"
                            value={draft.doublePrice ?? item.doublePrice}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id], doublePrice: e.target.value },
                              }))
                            }
                            className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-1.5 text-xs font-black t-ink outline-none"
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveItemPrice(item)}
                        className="btn-primary rounded-xl px-3.5 py-2 text-xs font-black shrink-0"
                      >
                        ذخیره قیمت
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditorState({ mode: "edit", item })}
                        className="chip rounded-xl px-3 py-2 text-xs font-black flex items-center gap-1 shrink-0 hover:border-[var(--red)]"
                        title="ویرایش نام، عکس، آیکون و ترکیبات"
                      >
                        <Pencil size={13} />
                        <span>عکس / آیکون / ویرایش</span>
                      </button>

                      {item.isCustom &&
                        (confirmDeleteItemId === item.id ? (
                          <div className="flex items-center gap-1 bg-red-500/15 border border-red-500/40 rounded-xl px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomItem(item.id)}
                              className="text-[11px] font-black text-red-400"
                            >
                              حذف قطعی
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItemId("")}
                              className="text-[11px] t-soft font-bold mr-1"
                            >
                              لغو
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItemId(item.id)}
                            className="chip rounded-xl p-2 t-soft hover:text-red-400 shrink-0"
                            title="حذف محصول سفارشی"
                          >
                            <Trash2 size={14} />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Burger Add-ons / Toppings Manager */}
            <div className="pop-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--line)] pb-3">
                <div>
                  <h3 className="font-black text-sm sm:text-base t-ink">
                    مدیریت افزودنی‌ها و سس‌های اضافه برگر (تاپ‌آپ)
                  </h3>
                  <p className="text-[11px] t-soft font-bold mt-0.5">
                    این موارد هنگام باز کردن پاپ‌آپ هر برگر به مشتری نمایش داده می‌شوند.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={addonsBusy}
                  onClick={() => handleSaveAddons(addonsDraft)}
                  className="btn-primary rounded-xl px-4 py-2 text-xs font-black"
                >
                  {addonsBusy ? "در حال ذخیره..." : "ذخیره تغییرات افزودنی‌ها"}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {addonsDraft.map((addon, idx) => (
                  <div
                    key={addon.id || idx}
                    className="flex items-center gap-2 rounded-xl bg-[var(--bg-2)] border border-[var(--line)] p-2.5"
                  >
                    <input
                      value={addon.name}
                      onChange={(e) =>
                        setAddonsDraft((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a))
                        )
                      }
                      className="flex-1 min-w-0 rounded-lg brd bg-[var(--card)] px-2.5 py-1.5 text-xs font-bold t-ink outline-none"
                    />
                    <input
                      dir="ltr"
                      inputMode="numeric"
                      value={addon.price}
                      onChange={(e) =>
                        setAddonsDraft((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, price: digitsToNumber(e.target.value) } : a
                          )
                        )
                      }
                      className="w-24 rounded-lg brd bg-[var(--card)] px-2 py-1.5 text-xs font-black t-ink text-center outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAddonsDraft((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, available: a.available === false } : a
                          )
                        )
                      }
                      className={`px-2 py-1.5 rounded-lg text-[10px] font-black border shrink-0 ${
                        addon.available !== false
                          ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                          : "bg-red-500/15 text-red-400 border-red-500/40"
                      }`}
                    >
                      {addon.available !== false ? "فعال" : "غیرفعال"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAddonsDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 t-soft hover:text-red-400"
                      aria-label="حذف افزودنی"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add new add-on row */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line)]">
                <input
                  value={newAddonName}
                  onChange={(e) => setNewAddonName(e.target.value)}
                  placeholder="نام افزودنی جدید (مثلاً پنیر چدار اضافه)"
                  className="flex-1 min-w-[160px] rounded-xl brd bg-[var(--bg-2)] px-3 py-2 text-xs font-bold t-ink outline-none"
                />
                <input
                  dir="ltr"
                  inputMode="numeric"
                  value={newAddonPrice}
                  onChange={(e) => setNewAddonPrice(e.target.value)}
                  placeholder="قیمت (تومان)"
                  className="w-32 rounded-xl brd bg-[var(--bg-2)] px-3 py-2 text-xs font-black t-ink text-center outline-none"
                />
                <select
                  value={newAddonCategory}
                  onChange={(e) => setNewAddonCategory(e.target.value)}
                  className="rounded-xl brd bg-[var(--bg-2)] px-2.5 py-2 text-xs font-bold t-ink outline-none"
                >
                  <option value="toppings">تاپینگ / مخلفات</option>
                  <option value="sauces">سس دیپ</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const cleanName = newAddonName.trim();
                    if (!cleanName) return;
                    const next = [
                      ...addonsDraft,
                      {
                        id: `addon-${Date.now().toString(36)}`,
                        name: cleanName,
                        price: digitsToNumber(newAddonPrice),
                        category: newAddonCategory,
                        available: true,
                      },
                    ];
                    setAddonsDraft(next);
                    setNewAddonName("");
                    setNewAddonPrice("");
                    handleSaveAddons(next);
                  }}
                  className="chip rounded-xl px-3.5 py-2 text-xs font-black flex items-center gap-1"
                >
                  <Plus size={14} />
                  افزودن
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: SETTINGS ==================== */}
        {tab === "settings" && (
          <form onSubmit={handleSaveSettings} className="max-w-2xl pop-card p-5 sm:p-6 space-y-5">
            <h3 className="font-black text-base t-ink border-b border-[var(--line)] pb-3">
              تنظیمات کارت‌به‌کارت و فروشگاه
            </h3>

            {settingsMsg && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-black text-emerald-400">
                {settingsMsg}
              </div>
            )}

            {!String(settingsForm.cardNumber || "").trim() && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 text-xs font-black text-amber-400 leading-6">
                پرداخت کارت‌به‌کارت غیرفعال است تا شماره کارت را وارد کنید؛ تا آن زمان مشتری‌ها فقط
                می‌توانند «پرداخت در محل» را انتخاب کنند.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-black t-ink mb-1">شماره کارت بانکی</label>
                <input
                  dir="ltr"
                  value={settingsForm.cardNumber || ""}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, cardNumber: e.target.value }))
                  }
                  placeholder="6037-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none focus:border-[var(--red)]"
                />
              </div>
              <div>
                <label className="block text-xs font-black t-ink mb-1">نام بانک</label>
                <input
                  value={settingsForm.bankName || ""}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, bankName: e.target.value }))}
                  placeholder="بانک ملی"
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-black t-ink mb-1">نام صاحب کارت</label>
                <input
                  value={settingsForm.cardOwner || ""}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, cardOwner: e.target.value }))}
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--line)]">
              <div>
                <label className="block text-xs font-black t-ink mb-1">هزینه پیک (تومان)</label>
                <input
                  dir="ltr"
                  inputMode="numeric"
                  value={settingsForm.deliveryFee ?? 45000}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, deliveryFee: e.target.value }))}
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-black t-ink mb-1">
                  پیک رایگان از مبلغ (۰ = غیرفعال)
                </label>
                <input
                  dir="ltr"
                  inputMode="numeric"
                  value={settingsForm.freeDeliveryThreshold ?? 0}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, freeDeliveryThreshold: e.target.value }))
                  }
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-black t-ink mb-1">زمان آماده‌سازی (دقیقه)</label>
                <input
                  dir="ltr"
                  inputMode="numeric"
                  value={settingsForm.estimatedPrepMinutes ?? 25}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, estimatedPrepMinutes: e.target.value }))
                  }
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--line)]">
              <div>
                <label className="block text-xs font-black t-ink mb-1">ساعت شروع کاری (۰ تا ۲۴)</label>
                <input
                  dir="ltr"
                  inputMode="numeric"
                  value={settingsForm.openHour ?? 12}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, openHour: e.target.value }))}
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-black t-ink mb-1">ساعت پایان کاری (۰ تا ۲۴)</label>
                <input
                  dir="ltr"
                  inputMode="numeric"
                  value={settingsForm.closeHour ?? 24}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, closeHour: e.target.value }))}
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none"
                />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[var(--line)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black t-ink">پذیرش سفارش آنلاین از سایت</span>
                <button
                  type="button"
                  onClick={() =>
                    setSettingsForm((s) => ({ ...s, acceptingOrders: !s.acceptingOrders }))
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black border ${
                    settingsForm.acceptingOrders
                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                      : "bg-red-500/15 text-red-400 border-red-500/40"
                  }`}
                >
                  {settingsForm.acceptingOrders ? "فعال ✓" : "متوقف ✕"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-black t-ink">امکان انتخاب «پرداخت در محل»</span>
                <button
                  type="button"
                  onClick={() =>
                    setSettingsForm((s) => ({ ...s, allowPayAtLocation: !s.allowPayAtLocation }))
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black border ${
                    settingsForm.allowPayAtLocation
                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                      : "bg-zinc-500/15 t-soft border-[var(--line)]"
                  }`}
                >
                  {settingsForm.allowPayAtLocation ? "فعال ✓" : "فقط کارت‌به‌کارت"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black t-ink">درگاه پرداخت آنلاین</span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={settingsForm.gatewayProvider || ""}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, gatewayProvider: e.target.value }))}
                    className="rounded-xl brd bg-[var(--bg-2)] px-2.5 py-1.5 text-[11px] font-black t-ink outline-none"
                  >
                    <option value="">انتخاب نشده</option>
                    <option value="zarinpal">زرین‌پال</option>
                    <option value="zibal">زیبال</option>
                    <option value="idpay">آیدی‌پی</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setSettingsForm((s) => ({ ...s, onlinePaymentEnabled: !s.onlinePaymentEnabled }))}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black border ${
                      settingsForm.onlinePaymentEnabled
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                        : "bg-zinc-500/15 t-soft border-[var(--line)]"
                    }`}
                  >
                    {settingsForm.onlinePaymentEnabled ? "فعال ✓" : "غیرفعال"}
                  </button>
                </div>
              </div>
              <p className="text-[11px] t-soft leading-5">
                زیرساخت درگاه آماده است؛ فعال‌سازی نهایی بعد از گرفتن مرچنت و ثبت کلید درگاه انجام می‌شود.
              </p>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black t-ink">وضعیت باز بودن فروشگاه در سایت</span>
                <div className="flex gap-1.5">
                  {[
                    { id: "auto", label: "خودکار (ساعت کاری)" },
                    { id: "open", label: "باز (دستی)" },
                    { id: "closed", label: "بسته (دستی)" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSettingsForm((s) => ({ ...s, storeOpenOverride: opt.id }))}
                      className={`chip rounded-xl px-3 py-1.5 text-[11px] font-black ${
                        settingsForm.storeOpenOverride === opt.id ? "chip-active" : ""
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--line)] space-y-2.5">
              <label className="block text-xs font-black t-ink mb-1">تغییر رمز عبور ادمین</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="password"
                  inputMode="text"
                  dir="ltr"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={pinForm.currentPin}
                  onChange={(e) =>
                    setPinForm((p) => ({ ...p, currentPin: e.target.value }))
                  }
                  placeholder="رمز فعلی"
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none focus:border-[var(--red)]"
                />
                <input
                  type="password"
                  inputMode="text"
                  dir="ltr"
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={pinForm.newPin}
                  onChange={(e) => setPinForm((p) => ({ ...p, newPin: e.target.value }))}
                  placeholder="رمز جدید (حداقل ۴ کاراکتر)"
                  className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink outline-none focus:border-[var(--red)]"
                />
              </div>
              {pinMsg && (
                <p
                  className={`text-[11px] font-bold ${
                    pinMsg.includes("✓") ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {pinMsg}
                </p>
              )}
              <button
                type="button"
                disabled={pinBusy || !pinForm.currentPin || !pinForm.newPin}
                onClick={handleChangePin}
                className="chip rounded-xl px-3.5 py-2 text-xs font-black"
              >
                {pinBusy ? "در حال ذخیره..." : "تغییر رمز عبور"}
              </button>
            </div>

            <button
              type="submit"
              disabled={settingsBusy}
              className="btn-primary w-full rounded-2xl py-3 font-black text-sm"
            >
              {settingsBusy ? "در حال ذخیره..." : "ذخیره تنظیمات"}
            </button>
          </form>
        )}
      </main>

      {/* Menu Item Create / Edit Modal */}
      {editorState && (
        <MenuItemEditorModal
          key={editorState.mode === "edit" ? editorState.item?.id : "create"}
          item={editorState.mode === "edit" ? editorState.item : null}
          defaultCategory={menuCategory}
          onClose={() => setEditorState(null)}
          onError={handleAdminError}
          onSaved={async (msg, savedCat, savedId) => {
            setEditorState(null);
            if (savedId) {
              setPriceDrafts((prev) => {
                const next = { ...prev };
                delete next[savedId];
                return next;
              });
            }
            if (savedCat) setMenuCategory(savedCat);
            await refreshBootstrap();
            playSound("pop");
            setMenuMsg(msg);
            setTimeout(() => setMenuMsg(""), 3000);
          }}
        />
      )}

      {/* Receipt Lightbox Modal */}
      {receiptLightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => setReceiptLightbox(null)}
        >
          <div className="relative max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setReceiptLightbox(null)}
              className="absolute -top-3 -left-3 w-10 h-10 rounded-full bg-[var(--red)] text-white flex items-center justify-center shadow-lg"
            >
              <X size={20} />
            </button>
            <img
              src={receiptLightbox}
              alt="بزرگنمایی فیش واریزی"
              className="w-full max-h-[82vh] object-contain rounded-2xl border-2 border-white/20 bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
