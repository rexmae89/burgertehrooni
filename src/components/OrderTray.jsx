import { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Plus,
  Minus,
  Trash2,
  MessageCircle,
  Copy,
  ShoppingBag,
  Check,
  CreditCard,
  Upload,
  Search,
  Clock,
  ChevronRight,
  ChevronLeft,
  UtensilsCrossed,
  Bike,
  Store,
  AlertCircle,
  RefreshCw,
  Receipt,
  CheckCircle2,
  Flame,
} from "lucide-react";
import confetti from "canvas-confetti";
import { BRAND, faNum, priceLabel } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import ItemArt from "./ItemArt.jsx";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_META,
  PAYMENT_STATUS_META,
  compressImageToDataUrl,
  createOrderApi,
  fetchOrderApi,
  formatTimeFa,
  normalizeDigits,
  orderReceiptUrl,
  reuploadReceiptApi,
  timeAgoFa,
} from "../utils/ordersApi.js";

function buildOrderText(lines, total, table) {
  let text = "🍔 سفارش — طهرونی برگر\n";
  if (table) text += `میز شماره ${faNum(table)}\n`;
  text += "\n";
  lines.forEach((l, i) => {
    const linePrice = (l.item.price || 0) * l.qty;
    text += `${faNum(i + 1)}) ${l.item.name} × ${faNum(l.qty)} — ${priceLabel(linePrice)}\n`;
  });
  text += `\nجمع: ${priceLabel(total)}\n\nممنون 🙏`;
  return text;
}

const STEP_LABELS = ["سبد خرید", "روش تحویل", "پرداخت و ثبت"];

function OrderProgress({ order }) {
  if (order.status === "cancelled") {
    return (
      <div className="rounded-xl bg-red-500/10 border border-red-500/35 p-3 text-xs font-bold text-red-400 flex items-center gap-2">
        <AlertCircle size={16} className="shrink-0" />
        <span>این سفارش لغو شده است{order.rejectReason ? `: ${order.rejectReason}` : "."}</span>
      </div>
    );
  }

  const steps =
    order.paymentMethod === "card_to_card"
      ? [
          { key: "awaiting_payment", label: "بررسی فیش" },
          { key: "confirmed", label: "تایید آشپزخانه" },
          { key: "preparing", label: "در حال پخت" },
          { key: "ready", label: order.orderType === "delivery" ? "ارسال پیک" : "آماده تحویل" },
        ]
      : [
          { key: "confirmed", label: "ثبت و تایید" },
          { key: "preparing", label: "در حال پخت" },
          { key: "ready", label: order.orderType === "delivery" ? "ارسال پیک" : "آماده تحویل" },
          { key: "completed", label: "تحویل شد" },
        ];

  const currentIdx = (() => {
    if (order.status === "completed") return steps.length - 1;
    const found = steps.findIndex((s) => s.key === order.status);
    if (found >= 0) return found;
    return order.status === "awaiting_payment" ? 0 : 1;
  })();

  return (
    <div className="pt-2 pb-1">
      <div className="flex items-center justify-between gap-1">
        {steps.map((s, idx) => {
          const done = idx < currentIdx || order.status === "completed";
          const active = idx === currentIdx && order.status !== "completed";
          return (
            <div key={s.key} className="flex-1 flex flex-col items-center text-center relative">
              {idx > 0 && (
                <div
                  className={`absolute top-3 -right-1/2 w-full h-[2px] -z-0 ${
                    idx <= currentIdx ? "bg-[var(--red)]" : "bg-[var(--line)]"
                  }`}
                />
              )}
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black z-10 border transition-all ${
                  done
                    ? "bg-emerald-500 text-white border-emerald-400"
                    : active
                    ? "bg-[var(--red)] text-white border-white shadow-[0_0_12px_var(--red)] animate-pulse"
                    : "bg-[var(--card)] t-soft border-[var(--line)]"
                }`}
              >
                {done ? <Check size={12} /> : faNum(idx + 1)}
              </div>
              <span
                className={`mt-1.5 text-[10px] font-extrabold leading-tight ${
                  active || done ? "t-ink" : "t-soft"
                }`}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TrackedOrderCard({ order, trackingToken, onUpdated }) {
  const [reupFile, setReupFile] = useState("");
  const [reupRef, setReupRef] = useState("");
  const [reupBusy, setReupBusy] = useState(false);
  const [reupErr, setReupErr] = useState("");
  const fileInputRef = useRef(null);

  const statusMeta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.confirmed;
  const typeMeta = ORDER_TYPE_META[order.orderType] || ORDER_TYPE_META.dine_in;
  const payMeta = PAYMENT_STATUS_META[order.paymentStatus] || PAYMENT_STATUS_META.pending_verification;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setReupErr("");
      const dataUrl = await compressImageToDataUrl(file);
      setReupFile(dataUrl);
    } catch (err) {
      setReupErr(err.message);
    }
  };

  const handleReupload = async () => {
    if (!trackingToken) return;
    if (!reupFile && !normalizeDigits(reupRef).trim()) {
      setReupErr("لطفاً تصویر فیش جدید یا شماره پیگیری را وارد کنید.");
      return;
    }
    setReupBusy(true);
    setReupErr("");
    try {
      await reuploadReceiptApi(order.orderCode, {
        trackingToken,
        receiptImageDataUrl: reupFile || undefined,
        receiptRefCode: normalizeDigits(reupRef).trim() || undefined,
      });
      setReupFile("");
      setReupRef("");
      onUpdated?.();
    } catch (err) {
      setReupErr(err.message);
    } finally {
      setReupBusy(false);
    }
  };

  const whatsappSummary = `سلام، سفارش من با کد ${order.orderCode} ثبت شد.\nمبلغ: ${priceLabel(order.total)}`;
  const whatsappUrl = `https://wa.me/${BRAND.phoneIntl}?text=${encodeURIComponent(whatsappSummary)}`;

  return (
    <div className="rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] p-4 space-y-3">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-base t-ink tracking-wide" dir="ltr">
              #{order.orderCode}
            </span>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${typeMeta.badgeClass}`}>
              {typeMeta.emoji} {typeMeta.shortLabel}
              {order.tableNumber ? ` • میز ${faNum(order.tableNumber)}` : ""}
            </span>
          </div>
          <p className="text-[11px] t-soft font-bold mt-0.5">
            {timeAgoFa(order.createdAt)} ({formatTimeFa(order.createdAt)})
            {order.estimatedPrepMinutes && !["completed", "cancelled"].includes(order.status)
              ? ` • زمان تقریبی: ${faNum(order.estimatedPrepMinutes)} دقیقه`
              : ""}
          </p>
        </div>

        <span className={`text-[11px] font-black px-2.5 py-1 rounded-xl border shrink-0 ${statusMeta.badgeClass}`}>
          {statusMeta.label}
        </span>
      </div>

      {/* Stepper */}
      <OrderProgress order={order} />

      {/* Payment badge */}
      <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--line)]">
        <span className={`px-2 py-0.5 rounded-lg border font-bold text-[11px] ${payMeta.badgeClass}`}>
          {payMeta.label}
        </span>
        <span className="font-black t-red text-sm">{priceLabel(order.total)}</span>
      </div>

      {/* Rejected receipt re-upload box */}
      {order.paymentStatus === "rejected" && trackingToken && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/35 p-3 space-y-2.5">
          <p className="text-xs font-black text-red-400 flex items-center gap-1.5">
            <AlertCircle size={15} />
            فیش تایید نشد: {order.rejectReason || "لطفاً فیش صحیح را ارسال کنید."}
          </p>
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="chip rounded-xl px-3 py-2 text-xs font-extrabold flex items-center gap-1.5 flex-1 justify-center"
              >
                <Upload size={14} />
                {reupFile ? "تصویر جدید انتخاب شد ✓" : "آپلود فیش جدید"}
              </button>
              <input
                value={reupRef}
                onChange={(e) => setReupRef(e.target.value)}
                placeholder="یا کد پیگیری"
                className="w-28 rounded-xl brd bg-[var(--card)] px-2.5 py-1.5 text-xs font-bold t-ink text-center outline-none"
              />
            </div>
            {reupErr && <p className="text-[11px] text-red-400 font-bold">{reupErr}</p>}
            <button
              type="button"
              disabled={reupBusy}
              onClick={handleReupload}
              className="btn-primary rounded-xl py-2 text-xs font-black w-full"
            >
              {reupBusy ? "در حال ارسال..." : "ارسال مجدد فیش برای تایید"}
            </button>
          </div>
        </div>
      )}

      {/* Items summary */}
      <div className="bg-[var(--card)]/70 rounded-xl p-2.5 space-y-1 border border-[var(--line)]">
        {(order.items || []).map((line, i) => (
          <div key={i} className="flex items-center justify-between text-xs font-bold">
            <span className="t-ink">
              {line.name} <span className="t-red">× {faNum(line.qty)}</span>
            </span>
            <span className="t-soft font-menu">{priceLabel(line.lineTotal)}</span>
          </div>
        ))}
        {order.deliveryFee > 0 && (
          <div className="flex items-center justify-between text-[11px] font-bold t-soft pt-1 border-t border-[var(--line)]">
            <span>هزینه پیک</span>
            <span>{priceLabel(order.deliveryFee)}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-extrabold t-soft hover:t-ink flex items-center gap-1"
        >
          <MessageCircle size={13} />
          پشتیبانی واتساپ
        </a>
        {(order.receiptImageUrl || order.hasReceipt) && trackingToken && (
          <a
            href={orderReceiptUrl(order.orderCode, trackingToken)}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-extrabold t-red flex items-center gap-1"
          >
            <Receipt size={13} />
            مشاهده فیش ارسالی
          </a>
        )}
      </div>
    </div>
  );
}

export default function OrderTray({ open, onClose, initialTab = "cart" }) {
  const {
    trayLines,
    trayTotal,
    changeQty,
    removeFromTray,
    clearTray,
    playSound,
    settings,
    isOpen,
    refreshBootstrap,
    trackedOrders,
    trackedTokens,
    activeOrderCount,
    addTrackedOrder,
    refreshTrackedOrders,
  } = useStore();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [step, setStep] = useState(1);

  // Order form fields
  const [orderType, setOrderType] = useState("dine_in");
  const [tableNumber, setTableNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pickupTime, setPickupTime] = useState("فوری (حدود ۲۵ دقیقه)");
  const [notes, setNotes] = useState("");

  // Payment fields
  const [paymentMethod, setPaymentMethod] = useState("card_to_card");
  const [receiptRefCode, setReceiptRefCode] = useState("");
  const [receiptDataUrl, setReceiptDataUrl] = useState("");
  const [receiptFileName, setReceiptFileName] = useState("");

  // UI feedback
  const [copiedKey, setCopiedKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [justOrderedCode, setJustOrderedCode] = useState("");

  // Manual code lookup in tracker tab
  const [lookupCode, setLookupCode] = useState("");
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);

  const fileRef = useRef(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg("");
      refreshBootstrap();
      refreshTrackedOrders();
    }
  }, [open, initialTab, refreshBootstrap, refreshTrackedOrders]);

  // Live poll tracked orders while tracking tab is visible
  useEffect(() => {
    if (!open || activeTab !== "track") return;
    const id = setInterval(() => {
      refreshTrackedOrders();
    }, 8000);
    return () => clearInterval(id);
  }, [open, activeTab, refreshTrackedOrders]);

  useEffect(() => {
    if (trayLines.length === 0 && step > 1) {
      setStep(1);
    }
  }, [trayLines.length, step]);

  const deliveryFee = useMemo(() => {
    if (orderType !== "delivery") return 0;
    const threshold = Number(settings.freeDeliveryThreshold) || 0;
    if (threshold > 0 && trayTotal >= threshold) return 0;
    return Number(settings.deliveryFee) || 0;
  }, [orderType, settings.deliveryFee, settings.freeDeliveryThreshold, trayTotal]);

  const grandTotal = trayTotal + deliveryFee;

  const cardReady = Boolean(String(settings.cardNumber || "").trim());
  const paymentBlocked = !cardReady && !settings.allowPayAtLocation;

  // Without a configured card number, card-to-card is not an option.
  useEffect(() => {
    if (!cardReady && settings.allowPayAtLocation && paymentMethod === "card_to_card") {
      setPaymentMethod("pay_at_location");
    }
  }, [cardReady, settings.allowPayAtLocation, paymentMethod]);

  const orderText = useMemo(
    () => buildOrderText(trayLines, trayTotal, tableNumber),
    [trayLines, trayTotal, tableNumber]
  );
  const whatsappUrl = `https://wa.me/${BRAND.phoneIntl}?text=${encodeURIComponent(orderText)}`;

  if (!open) return null;

  const copyValue = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      playSound("pop");
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleReceiptSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setErrorMsg("");
      const compressed = await compressImageToDataUrl(file);
      setReceiptDataUrl(compressed);
      setReceiptFileName(file.name);
      playSound("pop");
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const validateStep2 = () => {
    setErrorMsg("");
    if (orderType === "dine_in") {
      if (!normalizeDigits(tableNumber).trim()) {
        setErrorMsg("لطفاً شماره میز را انتخاب یا وارد کنید.");
        return false;
      }
    } else if (orderType === "pickup") {
      if (!customerName.trim()) {
        setErrorMsg("لطفاً نام خود را وارد کنید.");
        return false;
      }
      const cleanPhone = normalizeDigits(customerPhone).replace(/\s+/g, "");
      if (cleanPhone.length < 8) {
        setErrorMsg("لطفاً شماره تماس معتبر وارد کنید.");
        return false;
      }
    } else if (orderType === "delivery") {
      if (!customerName.trim()) {
        setErrorMsg("لطفاً نام تحویل‌گیرنده را وارد کنید.");
        return false;
      }
      const cleanPhone = normalizeDigits(customerPhone).replace(/\s+/g, "");
      if (cleanPhone.length < 8) {
        setErrorMsg("لطفاً شماره موبایل معتبر وارد کنید.");
        return false;
      }
      if (address.trim().length < 5) {
        setErrorMsg("لطفاً آدرس دقیق تحویل در اردبیل را بنویسید.");
        return false;
      }
    }
    return true;
  };

  const handleSubmitOrder = async () => {
    setErrorMsg("");
    if (paymentMethod === "card_to_card" && !cardReady) {
      setErrorMsg(
        "پرداخت کارت‌به‌کارت هنوز توسط رستوران تنظیم نشده است؛ لطفاً «پرداخت در محل» را انتخاب کنید."
      );
      return;
    }
    if (paymentMethod === "card_to_card" && !receiptDataUrl && !normalizeDigits(receiptRefCode).trim()) {
      setErrorMsg("لطفاً تصویر فیش واریزی را آپلود کنید یا شماره پیگیری / ۴ رقم آخر کارت را وارد نمایید.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        orderType,
        tableNumber: normalizeDigits(tableNumber).trim(),
        customerName: customerName.trim(),
        customerPhone: normalizeDigits(customerPhone).trim(),
        address: address.trim(),
        pickupTime,
        notes: notes.trim(),
        paymentMethod,
        receiptImageDataUrl: paymentMethod === "card_to_card" ? receiptDataUrl || undefined : undefined,
        receiptRefCode:
          paymentMethod === "card_to_card" ? normalizeDigits(receiptRefCode).trim() : undefined,
        items: trayLines.map((l) => ({ id: l.id, qty: l.qty })),
      };

      const res = await createOrderApi(payload);
      addTrackedOrder(res.order, res.trackingToken);
      setJustOrderedCode(res.order.orderCode);
      clearTray();
      setReceiptDataUrl("");
      setReceiptFileName("");
      setReceiptRefCode("");
      setNotes("");
      setStep(1);
      setActiveTab("track");
      playSound("bell");
      try {
        confetti({ particleCount: 55, spread: 75, origin: { y: 0.75 } });
      } catch {
        /* ignore */
      }
    } catch (err) {
      setErrorMsg(err.message || "خطا در ثبت سفارش");
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualLookup = async (e) => {
    e.preventDefault();
    const clean = normalizeDigits(lookupCode).replace(/^#+/, "").trim();
    if (!clean) return;
    setLookupBusy(true);
    setLookupError("");
    setLookupResult(null);
    try {
      const normalizedCode = clean.toUpperCase().startsWith("TB-")
        ? clean.toUpperCase()
        : `TB-${clean.toUpperCase()}`;
      const saved = trackedTokens.find(
        (t) => t.orderCode.toUpperCase() === normalizedCode
      );
      const data = await fetchOrderApi(normalizedCode, saved?.trackingToken);
      setLookupResult(data.order);
    } catch (err) {
      setLookupError(err.message || "سفارش پیدا نشد");
    } finally {
      setLookupBusy(false);
    }
  };

  const hasUnavailableItem = trayLines.some((l) => l.item.available === false);

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" />
      <div
        className="absolute bottom-0 inset-x-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:inset-x-auto sm:left-6 sm:w-[470px] bg-[var(--card)] rounded-t-3xl sm:rounded-3xl border-2 border-[var(--ink)] shadow-2xl pop-in max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="پنل سفارش و پیگیری"
      >
        {/* Top Header + Tabs */}
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[var(--line)] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-base sm:text-lg t-ink flex items-center gap-2">
              <ShoppingBag size={20} className="t-red" />
              <span>سفارش آنلاین طهرونی برگر</span>
            </h3>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full brd flex items-center justify-center hover:bg-[var(--red)] hover:text-white transition-colors"
              aria-label="بستن پنل سفارش"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("cart");
                setJustOrderedCode("");
                setErrorMsg("");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "cart"
                  ? "bg-[var(--red)] text-white shadow-md"
                  : "t-soft hover:t-ink"
              }`}
            >
              <ShoppingBag size={14} />
              <span>سینی و ثبت سفارش</span>
              {trayLines.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/25">
                  {faNum(trayLines.reduce((s, l) => s + l.qty, 0))}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("track");
                setErrorMsg("");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "track"
                  ? "bg-[var(--red)] text-white shadow-md"
                  : "t-soft hover:t-ink"
              }`}
            >
              <Clock size={14} />
              <span>پیگیری سفارش</span>
              {activeOrderCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
          </div>
        </div>

        {/* ===================== TAB 1: CART & CHECKOUT ===================== */}
        {activeTab === "cart" && (
          <>
            {/* Empty State */}
            {trayLines.length === 0 ? (
              <div className="flex-1 overflow-y-auto px-5 py-12 text-center">
                <span className="text-5xl block mb-3">🛒</span>
                <p className="font-black t-ink text-base">سینیت خالیه!</p>
                <p className="t-soft text-sm mt-1">
                  از منوی داغ طهرونی برگر یا فرایز انتخاب کن تا سفارشت رو ثبت کنیم.
                </p>
                {trackedOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("track")}
                    className="mt-5 chip rounded-xl px-4 py-2.5 text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Clock size={14} className="t-red" />
                    مشاهده وضعیت سفارش‌های قبلی ({faNum(trackedOrders.length)})
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Stepper indicator */}
                <div className="px-5 py-2.5 bg-[var(--bg-2)]/70 border-b border-[var(--line)] flex items-center justify-between gap-2 shrink-0">
                  {STEP_LABELS.map((lbl, idx) => {
                    const num = idx + 1;
                    const active = step === num;
                    const done = step > num;
                    return (
                      <button
                        key={lbl}
                        type="button"
                        disabled={num > step}
                        onClick={() => num < step && setStep(num)}
                        className={`flex items-center gap-1.5 text-[11px] font-black transition-opacity ${
                          active ? "t-red" : done ? "t-ink" : "t-soft opacity-60"
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                            active
                              ? "bg-[var(--red)] text-white"
                              : done
                              ? "bg-emerald-500 text-white"
                              : "bg-[var(--card)] border border-[var(--line)]"
                          }`}
                        >
                          {done ? <Check size={11} /> : faNum(num)}
                        </span>
                        <span>{lbl}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
                  {!settings.acceptingOrders && (
                    <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs font-bold text-amber-400 flex items-center gap-2">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>ثبت سفارش آنلاین هم‌اکنون موقتاً متوقف است. لطفاً تماس بگیرید.</span>
                    </div>
                  )}

                  {!isOpen && settings.acceptingOrders && (
                    <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs font-bold text-amber-400 flex items-center gap-2">
                      <Clock size={16} className="shrink-0" />
                      <span>
                        ساعت کاری رستوران تمام شده است؛ ثبت سفارش آنلاین از ساعت{" "}
                        {faNum(settings.hours?.open ?? 12)} تا {faNum(settings.hours?.close ?? 24)}{" "}
                        فعال است.
                      </span>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs font-bold text-red-400 flex items-start gap-2">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {/* -------- STEP 1: CART ITEMS -------- */}
                  {step === 1 && (
                    <div className="space-y-3">
                      {trayLines.map((l) => {
                        const unavail = l.item.available === false;
                        return (
                          <div
                            key={l.id}
                            className={`flex items-center gap-3 bg-[var(--bg-2)] rounded-2xl p-3 brd ${
                              unavail ? "opacity-60 border-red-500/50" : ""
                            }`}
                          >
                            <div className="shrink-0">
                              <ItemArt item={l.item} size={50} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-black font-menu t-ink text-sm truncate">
                                {l.item.name}
                              </p>
                              <p className="text-[11px] font-bold font-menu t-red mt-0.5">
                                {unavail ? "ناموجود شده (حذف کنید)" : priceLabel(l.item.price)}
                              </p>
                              <div className="flex items-center gap-2 mt-1.5">
                                <button
                                  onClick={() => {
                                    changeQty(l.id, -1);
                                    playSound("drop");
                                  }}
                                  className="w-7 h-7 rounded-lg brd bg-[var(--card)] flex items-center justify-center"
                                  aria-label="کم کردن"
                                >
                                  <Minus size={13} />
                                </button>
                                <span className="font-black text-sm w-6 text-center">
                                  {faNum(l.qty)}
                                </span>
                                <button
                                  onClick={() => {
                                    changeQty(l.id, 1);
                                    playSound("pop");
                                  }}
                                  className="w-7 h-7 rounded-lg brd bg-[var(--card)] flex items-center justify-center"
                                  aria-label="اضافه کردن"
                                >
                                  <Plus size={13} />
                                </button>
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                removeFromTray(l.id);
                                playSound("drop");
                              }}
                              className="t-soft hover:t-red shrink-0 p-1"
                              aria-label="حذف"
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        );
                      })}

                      <div>
                        <label
                          htmlFor="order-notes"
                          className="block text-xs font-extrabold t-soft mb-1.5"
                        >
                          توضیحات برای آشپزخانه (اختیاری):
                        </label>
                        <textarea
                          id="order-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="مثلاً: بدون پیاز، سس گایز اضافه، گوشت کاملاً پخته..."
                          className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)] resize-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* -------- STEP 2: ORDER TYPE & DETAILS -------- */}
                  {step === 2 && (
                    <div className="space-y-4">
                      <div>
                        <p className="text-xs font-black t-ink mb-2">چطور سفارشتون رو تحویل می‌گیرید؟</p>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: "dine_in", label: "سالن (میز)", icon: UtensilsCrossed },
                            { id: "pickup", label: "بیرون‌بر", icon: Store },
                            { id: "delivery", label: "ارسال با پیک", icon: Bike },
                          ].map((opt) => {
                            const Icon = opt.icon;
                            const active = orderType === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setOrderType(opt.id);
                                  setErrorMsg("");
                                  playSound("pop");
                                }}
                                className={`p-3 rounded-2xl border-2 flex flex-col items-center gap-1.5 text-center transition-all ${
                                  active
                                    ? "bg-[var(--red)]/12 border-[var(--red)] t-ink shadow-[0_0_16px_rgba(255,42,59,0.2)]"
                                    : "bg-[var(--bg-2)] border-[var(--line)] t-soft hover:t-ink"
                                }`}
                              >
                                <Icon size={20} className={active ? "t-red" : ""} />
                                <span className="text-xs font-black">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {orderType === "dine_in" && (
                        <div className="space-y-3 bg-[var(--bg-2)] rounded-2xl p-3.5 border border-[var(--line)]">
                          <div>
                            <label className="block text-xs font-black t-ink mb-2">
                              شماره میز خود را انتخاب کنید:
                            </label>
                            <div className="grid grid-cols-6 gap-1.5 mb-2.5">
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((num) => (
                                <button
                                  key={num}
                                  type="button"
                                  onClick={() => setTableNumber(String(num))}
                                  className={`py-1.5 rounded-xl text-xs font-black border transition-all ${
                                    tableNumber === String(num)
                                      ? "bg-[var(--red)] text-white border-[var(--red)]"
                                      : "bg-[var(--card)] t-ink border-[var(--line)]"
                                  }`}
                                >
                                  {faNum(num)}
                                </button>
                              ))}
                            </div>
                            <input
                              inputMode="numeric"
                              value={tableNumber}
                              onChange={(e) =>
                                setTableNumber(normalizeDigits(e.target.value).replace(/\D/g, "").slice(0, 3))
                              }
                              placeholder="یا شماره میز دلخواه را بنویسید..."
                              className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              value={customerName}
                              onChange={(e) => setCustomerName(e.target.value)}
                              placeholder="نام (اختیاری)"
                              className="rounded-xl brd bg-[var(--card)] px-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                            />
                            <input
                              inputMode="tel"
                              dir="ltr"
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(normalizeDigits(e.target.value))}
                              placeholder="موبایل (اختیاری)"
                              className="rounded-xl brd bg-[var(--card)] px-3 py-2 text-xs font-bold t-ink text-center outline-none focus:border-[var(--red)]"
                            />
                          </div>
                        </div>
                      )}

                      {orderType === "pickup" && (
                        <div className="space-y-3 bg-[var(--bg-2)] rounded-2xl p-3.5 border border-[var(--line)]">
                          <div>
                            <label className="block text-xs font-black t-ink mb-1">
                              نام و نام خانوادگی *
                            </label>
                            <input
                              value={customerName}
                              onChange={(e) => setCustomerName(e.target.value)}
                              placeholder="مثلاً علی رضایی"
                              className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-black t-ink mb-1">
                              شماره موبایل *
                            </label>
                            <input
                              inputMode="tel"
                              dir="ltr"
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(normalizeDigits(e.target.value).slice(0, 14))}
                              placeholder="0914..."
                              className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-black t-ink mb-1.5">
                              زمان مراجعه حضوری:
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              {[
                                "فوری (حدود ۲۵ دقیقه)",
                                "۳۰ دقیقه دیگر",
                                "۴۵ دقیقه دیگر",
                                "۱ ساعت دیگر",
                              ].map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setPickupTime(t)}
                                  className={`py-2 px-2 rounded-xl text-[11px] font-black border ${
                                    pickupTime === t
                                      ? "bg-[var(--red)] text-white border-[var(--red)]"
                                      : "bg-[var(--card)] t-ink border-[var(--line)]"
                                  }`}
                                >
                                  {t}
                                </button>
                              ))}
                            </div>
                          </div>
                          <p className="text-[11px] t-soft font-bold">
                            آدرس تحویل: {BRAND.address}
                          </p>
                        </div>
                      )}

                      {orderType === "delivery" && (
                        <div className="space-y-3 bg-[var(--bg-2)] rounded-2xl p-3.5 border border-[var(--line)]">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs font-black t-ink mb-1">
                                نام تحویل‌گیرنده *
                              </label>
                              <input
                                value={customerName}
                                onChange={(e) => setCustomerName(e.target.value)}
                                placeholder="نام شما"
                                className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-black t-ink mb-1">
                                شماره موبایل *
                              </label>
                              <input
                                inputMode="tel"
                                dir="ltr"
                                value={customerPhone}
                                onChange={(e) =>
                                  setCustomerPhone(normalizeDigits(e.target.value).slice(0, 14))
                                }
                                placeholder="0914..."
                                className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-black t-ink mb-1">
                              آدرس دقیق در اردبیل (کوچه، پلاک، واحد) *
                            </label>
                            <textarea
                              rows={2}
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="مثلاً: شهرک آزادی، خیابان آذربایجان، کوچه سوم، پلاک ۱۲"
                              className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)] resize-none"
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs font-bold pt-1 border-t border-[var(--line)]">
                            <span className="t-soft">هزینه ارسال پیک در شهر:</span>
                            <span className="t-red font-black">
                              {deliveryFee === 0 ? "رایگان 🎉" : priceLabel(deliveryFee)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* -------- STEP 3: PAYMENT (CARD TO CARD) -------- */}
                  {step === 3 && (
                    <div className="space-y-3.5">
                      {paymentBlocked && (
                        <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-[11px] font-bold text-amber-400 leading-6">
                          پرداخت آنلاین هنوز توسط رستوران فعال نشده است. لطفاً تلفنی سفارش دهید.
                        </div>
                      )}

                      {(cardReady || settings.allowPayAtLocation) && (
                        <div
                          className={`grid gap-2 ${
                            cardReady && settings.allowPayAtLocation ? "grid-cols-2" : "grid-cols-1"
                          }`}
                        >
                          {cardReady && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod("card_to_card")}
                              className={`p-2.5 rounded-xl border-2 text-xs font-black flex items-center justify-center gap-1.5 ${
                                paymentMethod === "card_to_card"
                                  ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                                  : "bg-[var(--bg-2)] border-[var(--line)] t-soft"
                              }`}
                            >
                              <CreditCard size={15} className="t-red" />
                              <span>کارت‌به‌کارت</span>
                            </button>
                          )}
                          {settings.allowPayAtLocation && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod("pay_at_location")}
                              className={`p-2.5 rounded-xl border-2 text-xs font-black flex items-center justify-center gap-1.5 ${
                                paymentMethod === "pay_at_location"
                                  ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                                  : "bg-[var(--bg-2)] border-[var(--line)] t-soft"
                              }`}
                            >
                              <Store size={15} />
                              <span>پرداخت در محل</span>
                            </button>
                          )}
                        </div>
                      )}

                      {paymentMethod === "card_to_card" ? (
                        <div className="space-y-3">
                          {/* Stylish Bank Card */}
                          <div
                            className="rounded-2xl p-4 text-white relative overflow-hidden border border-white/15 shadow-lg"
                            style={{
                              background:
                                "linear-gradient(135deg, #1b1e28 0%, #2a1218 55%, #8f1422 100%)",
                            }}
                          >
                            <div className="flex items-center justify-between text-[11px] opacity-85 mb-2">
                              <span className="font-bold">{settings.bankName || "کارت بانکی"}</span>
                              <span className="font-black">مبلغ قابل واریز: {priceLabel(grandTotal)}</span>
                            </div>

                            <div className="flex items-center justify-between gap-2 my-2 bg-black/25 rounded-xl px-3 py-2 border border-white/10">
                              <span
                                className="font-black text-base sm:text-lg tracking-wider"
                                dir="ltr"
                              >
                                {settings.cardNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyValue(
                                    (settings.cardNumber || "").replace(/[^\d]/g, ""),
                                    "card"
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-black flex items-center gap-1 shrink-0"
                              >
                                {copiedKey === "card" ? <Check size={13} /> : <Copy size={13} />}
                                {copiedKey === "card" ? "کپی شد" : "کپی کارت"}
                              </button>
                            </div>

                            <div className="flex items-center justify-between text-xs mt-2">
                              <span className="opacity-85">به نام: <strong>{settings.cardOwner}</strong></span>
                              <button
                                type="button"
                                onClick={() => copyValue(String(grandTotal), "amount")}
                                className="text-[10px] underline opacity-90 hover:opacity-100"
                              >
                                {copiedKey === "amount" ? "مبلغ کپی شد ✓" : "کپی مبلغ"}
                              </button>
                            </div>
                          </div>

                          {/* Upload Receipt */}
                          <div className="bg-[var(--bg-2)] rounded-2xl p-3.5 border border-[var(--line)] space-y-3">
                            <p className="text-xs font-black t-ink">
                              ارسال فیش یا کد پیگیری برای تایید ادمین:
                            </p>

                            <input
                              ref={fileRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={handleReceiptSelect}
                            />

                            {receiptDataUrl ? (
                              <div className="relative rounded-xl overflow-hidden border border-[var(--line)] bg-black/30 p-2 flex items-center gap-3">
                                <img
                                  src={receiptDataUrl}
                                  alt="پیش‌نمایش فیش"
                                  className="w-16 h-16 rounded-lg object-cover shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-black t-ink truncate">
                                    {receiptFileName || "فیش واریزی"}
                                  </p>
                                  <p className="text-[11px] text-emerald-400 font-bold">
                                    آماده ارسال ✓
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReceiptDataUrl("");
                                    setReceiptFileName("");
                                  }}
                                  className="p-1.5 rounded-lg bg-red-500/20 text-red-400"
                                  aria-label="حذف تصویر"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => fileRef.current?.click()}
                                className="w-full py-3.5 px-4 rounded-xl border-2 border-dashed border-[var(--red)]/45 bg-[var(--card)] hover:bg-[var(--red)]/8 flex items-center justify-center gap-2 text-xs font-black t-ink transition-colors"
                              >
                                <Upload size={16} className="t-red" />
                                <span>آپلود اسکرین‌شات یا عکس فیش واریزی</span>
                              </button>
                            )}

                            <div>
                              <label className="block text-[11px] font-bold t-soft mb-1">
                                شماره پیگیری یا ۴ رقم آخر کارت مبدا:
                              </label>
                              <input
                                inputMode="numeric"
                                dir="ltr"
                                value={receiptRefCode}
                                onChange={(e) => setReceiptRefCode(normalizeDigits(e.target.value))}
                                placeholder="مثلاً 4821 یا 123456"
                                className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-[var(--bg-2)] rounded-2xl p-4 border border-[var(--line)] text-xs font-bold t-ink space-y-1.5">
                          <p className="font-black flex items-center gap-1.5">
                            <CheckCircle2 size={16} className="text-emerald-400" />
                            پرداخت هنگام تحویل با کارتخوان یا نقدی
                          </p>
                          <p className="t-soft leading-6">
                            سفارش شما بلافاصله در آشپزخانه ثبت می‌شود و مبلغ را هنگام تحویل در سالن، صندوق یا به پیک پرداخت می‌کنید.
                          </p>
                        </div>
                      )}

                      {/* Final Totals Breakdown */}
                      <div className="bg-[var(--bg-2)] rounded-2xl p-3 border border-[var(--line)] space-y-1 text-xs">
                        <div className="flex justify-between t-soft font-bold">
                          <span>جمع غذاها ({faNum(trayLines.reduce((s, l) => s + l.qty, 0))} عدد):</span>
                          <span>{priceLabel(trayTotal)}</span>
                        </div>
                        {deliveryFee > 0 && (
                          <div className="flex justify-between t-soft font-bold">
                            <span>هزینه پیک:</span>
                            <span>{priceLabel(deliveryFee)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-black text-sm pt-1 border-t border-[var(--line)]">
                          <span className="t-ink">مبلغ نهایی:</span>
                          <span className="t-red">{priceLabel(grandTotal)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Footer Actions */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--line)] bg-[var(--card)] space-y-2 shrink-0">
                  {step === 1 && (
                    <>
                      <div className="flex items-center justify-between text-sm">
                        <span className="t-soft font-bold">جمع سفارش:</span>
                        <span className="font-black t-red text-lg">{priceLabel(trayTotal)}</span>
                      </div>
                      <button
                        type="button"
                        disabled={hasUnavailableItem || !settings.acceptingOrders || !isOpen}
                        onClick={() => {
                          setErrorMsg("");
                          setStep(2);
                          playSound("pop");
                        }}
                        className={`btn-primary w-full rounded-2xl py-3 font-black text-sm flex items-center justify-center gap-2 ${
                          hasUnavailableItem || !settings.acceptingOrders || !isOpen
                            ? "opacity-45 cursor-not-allowed"
                            : ""
                        }`}
                      >
                        <span>ادامه و انتخاب روش تحویل</span>
                        <ChevronLeft size={17} />
                      </button>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold t-soft hover:t-ink flex items-center gap-1"
                        >
                          <MessageCircle size={13} />
                          ارسال مستقیم با واتساپ
                        </a>
                        <button
                          type="button"
                          onClick={() => copyValue(orderText, "text")}
                          className="text-[11px] font-bold t-soft hover:t-ink flex items-center gap-1"
                        >
                          {copiedKey === "text" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "text" ? "متن کپی شد!" : "کپی لیست سفارش"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearTray();
                            playSound("drop");
                          }}
                          className="text-[11px] font-bold t-soft hover:t-red"
                        >
                          خالی کردن
                        </button>
                      </div>
                    </>
                  )}

                  {step === 2 && (
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="btn-ghost rounded-2xl px-4 py-3 font-extrabold text-xs sm:text-sm flex items-center gap-1"
                      >
                        <ChevronRight size={16} />
                        بازگشت
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!validateStep2()) return;
                          if (!cardReady && settings.allowPayAtLocation) {
                            setPaymentMethod("pay_at_location");
                          }
                          setStep(3);
                          playSound("pop");
                        }}
                        className="btn-primary rounded-2xl px-4 py-3 font-black text-xs sm:text-sm flex-1 flex items-center justify-center gap-1.5"
                      >
                        <span>ادامه به پرداخت</span>
                        <ChevronLeft size={16} />
                      </button>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setStep(2)}
                        className="btn-ghost rounded-2xl px-4 py-3 font-extrabold text-xs sm:text-sm flex items-center gap-1"
                      >
                        <ChevronRight size={16} />
                        بازگشت
                      </button>
                      <button
                        type="button"
                        disabled={submitting || paymentBlocked}
                        onClick={handleSubmitOrder}
                        className="btn-primary rounded-2xl px-4 py-3 font-black text-xs sm:text-sm flex-1 flex items-center justify-center gap-2"
                      >
                        <Flame size={16} />
                        <span>{submitting ? "در حال ثبت سفارش..." : "ثبت نهایی سفارش"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* ===================== TAB 2: LIVE ORDER TRACKER ===================== */}
        {activeTab === "track" && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
            {justOrderedCode && (
              <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-3.5 text-xs space-y-1">
                <p className="font-black text-emerald-400 flex items-center gap-1.5 text-sm">
                  <CheckCircle2 size={17} />
                  سفارش شما با کد {justOrderedCode} ثبت شد!
                </p>
                <p className="t-ink font-bold leading-5">
                  وضعیت پخت و تایید فیش همین‌جا به صورت زنده به‌روزرسانی می‌شود.
                </p>
              </div>
            )}

            {/* Search by Code */}
            <form onSubmit={handleManualLookup} className="flex gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute top-1/2 right-3 -translate-y-1/2 t-soft" />
                <input
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  placeholder="کد پیگیری (مثلاً TB-1001 یا 1001)"
                  className="w-full rounded-xl brd bg-[var(--bg-2)] pr-9 pl-3 py-2.5 text-xs font-black t-ink outline-none focus:border-[var(--red)]"
                />
              </div>
              <button
                type="submit"
                disabled={lookupBusy}
                className="btn-primary rounded-xl px-4 text-xs font-black shrink-0"
              >
                {lookupBusy ? "..." : "جستجو"}
              </button>
            </form>

            {lookupError && (
              <p className="text-xs font-bold text-red-400">{lookupError}</p>
            )}

            <p className="text-[11px] t-soft font-bold leading-6">
              جستجو با کد، فقط برای سفارش‌هایی کار می‌کند که با همین دستگاه ثبت شده‌اند. اگر سفارش را
              روی دستگاه دیگری ثبت کرده‌اید، با پشتیبانی تماس بگیرید.
            </p>

            {lookupResult && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black t-red">نتیجه جستجو:</span>
                  <button
                    type="button"
                    onClick={() => setLookupResult(null)}
                    className="text-[11px] t-soft hover:t-ink font-bold"
                  >
                    بستن نتیجه
                  </button>
                </div>
                <TrackedOrderCard
                  order={lookupResult}
                  trackingToken={
                    trackedTokens.find((t) => t.orderCode === lookupResult.orderCode)?.trackingToken
                  }
                  onUpdated={() => handleManualLookup({ preventDefault: () => {} })}
                />
              </div>
            )}

            {/* Recent Device Orders */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black t-ink">سفارش‌های اخیر این دستگاه</h4>
                <button
                  type="button"
                  onClick={refreshTrackedOrders}
                  className="text-[11px] font-bold t-soft hover:t-red flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  بروزرسانی زنده
                </button>
              </div>

              {trackedOrders.length === 0 ? (
                <div className="text-center py-8 bg-[var(--bg-2)] rounded-2xl border border-[var(--line)]">
                  <span className="text-4xl block mb-2">📦</span>
                  <p className="text-xs font-black t-ink">هنوز سفارشی در این دستگاه ثبت نشده</p>
                  <p className="text-[11px] t-soft mt-1">
                    می‌توانید کد پیگیری سفارش خود را در کادر بالا جستجو کنید.
                  </p>
                </div>
              ) : (
                trackedOrders.map((ord) => (
                  <TrackedOrderCard
                    key={ord.orderCode}
                    order={ord}
                    trackingToken={
                      trackedTokens.find((t) => t.orderCode === ord.orderCode)?.trackingToken
                    }
                    onUpdated={refreshTrackedOrders}
                  />
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
