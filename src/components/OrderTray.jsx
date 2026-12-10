import { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Plus,
  Minus,
  Trash2,
  Phone,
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
  MapPin,
  UserRound,
  LogIn,
  UserPlus,
  LogOut,
  Save,
  KeyRound,
} from "lucide-react";
import confetti from "canvas-confetti";
import { BRANCHES, faNum, getBranchById, priceLabel } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import ItemArt from "./ItemArt.jsx";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_META,
  PAYMENT_STATUS_META,
  compressImageToDataUrl,
  createOrderApi,
  createPaymentApi,
  fetchOrderApi,
  formatTimeFa,
  normalizeDigits,
  orderReceiptUrl,
  reuploadReceiptApi,
  timeAgoFa,
} from "../utils/ordersApi.js";

function buildOrderText(lines, total, branch, table) {
  let text = `🍔 سفارش — طهرونی برگر (${branch.shortName})\n`;
  if (table) text += `میز شماره ${faNum(table)}\n`;
  text += "\n";
  lines.forEach((l, i) => {
    const addonNames = (l.resolvedAddons || []).map((a) => a.name).join("، ");
    text += `${faNum(i + 1)}) ${l.item.name} × ${faNum(l.qty)} — ${priceLabel(l.lineTotal)}\n`;
    if (addonNames) text += `   + افزودنی: ${addonNames}\n`;
  });
  text += `\nجمع کل: ${priceLabel(total)}`;
  return text;
}

const STEP_LABELS = ["سبد خرید", "شعبه و تحویل", "پرداخت و ثبت"];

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
  const branch = getBranchById(order.branchId);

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

  return (
    <div className="rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-black text-base t-ink tracking-wide" dir="ltr">
              #{order.orderCode}
            </span>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${typeMeta.badgeClass}`}>
              {typeMeta.emoji} {typeMeta.shortLabel}
              {order.tableNumber ? ` • میز ${faNum(order.tableNumber)}` : ""}
            </span>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--line)] t-soft">
              {order.branchName || branch.shortName}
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

      <OrderProgress order={order} />

      <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--line)]">
        <span className={`px-2 py-0.5 rounded-lg border font-bold text-[11px] ${payMeta.badgeClass}`}>
          {payMeta.label}
        </span>
        <span className="font-black t-red text-sm font-menu">{priceLabel(order.total)}</span>
      </div>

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
      <div className="bg-[var(--card)]/70 rounded-xl p-2.5 space-y-1.5 border border-[var(--line)]">
        {(order.items || []).map((line, i) => (
          <div key={i} className="space-y-0.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="t-ink">
                {line.name} <span className="t-red">× {faNum(line.qty)}</span>
              </span>
              <span className="t-soft font-menu">{priceLabel(line.lineTotal)}</span>
            </div>
            {Array.isArray(line.addons) && line.addons.length > 0 && (
              <p className="text-[10px] t-soft font-bold pr-2">
                + {line.addons.map((a) => a.name).join("، ")}
              </p>
            )}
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
          href={`tel:${branch.phone}`}
          className="text-[11px] font-extrabold t-soft hover:t-ink flex items-center gap-1"
        >
          <Phone size={13} className="t-red" />
          <span>تماس با {branch.shortName}</span>
          <span dir="ltr">({branch.phoneDisplay})</span>
        </a>
        {(order.receiptImageUrl || order.hasReceipt) && trackingToken && (
          <a
            href={orderReceiptUrl(order.orderCode, trackingToken)}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-extrabold t-red flex items-center gap-1"
          >
            <Receipt size={13} />
            مشاهده فیش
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
    addToTray,
    changeQty,
    removeFromTray,
    clearTray,
    playSound,
    settings,
    isOpen,
    liveMenu,
    branchId,
    setBranchId,
    refreshBootstrap,
    trackedOrders,
    trackedTokens,
    customer,
    customerLoading,
    accountOrders,
    registerCustomer,
    loginCustomer,
    logoutCustomer,
    updateCustomerProfile,
    changeCustomerPassword,
    refreshAccountOrders,
    activeOrderCount,
    addTrackedOrder,
    refreshTrackedOrders,
  } = useStore();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [step, setStep] = useState(1);

  const [orderType, setOrderType] = useState("dine_in");
  const [tableNumber, setTableNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pickupTime, setPickupTime] = useState("فوری (حدود ۲۵ دقیقه)");
  const [notes, setNotes] = useState("");

  const [paymentMethod, setPaymentMethod] = useState("card_to_card");
  const [receiptRefCode, setReceiptRefCode] = useState("");
  const [receiptDataUrl, setReceiptDataUrl] = useState("");
  const [receiptFileName, setReceiptFileName] = useState("");

  const [copiedKey, setCopiedKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [justOrderedCode, setJustOrderedCode] = useState("");

  const [lookupCode, setLookupCode] = useState("");
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);

  const [accountMode, setAccountMode] = useState("login");
  const [accountName, setAccountName] = useState("");
  const [accountPhone, setAccountPhone] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountAddress, setAccountAddress] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountMessage, setAccountMessage] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const fileRef = useRef(null);
  const selectedBranch = getBranchById(branchId);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg("");
      refreshBootstrap();
      refreshTrackedOrders();
    }
  }, [open, initialTab, refreshBootstrap, refreshTrackedOrders]);

  useEffect(() => {
    if (!customer) return;
    setProfileName(customer.name || "");
    setProfileAddress(customer.address || "");
    setCustomerName((prev) => prev || customer.name || "");
    setCustomerPhone((prev) => prev || customer.phone || "");
    setAddress((prev) => prev || customer.address || "");
  }, [customer]);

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
  const gatewayReady = Boolean(settings.onlinePaymentEnabled);
  const paymentBlocked = !cardReady && !settings.allowPayAtLocation && !gatewayReady;

  useEffect(() => {
    if (!cardReady && settings.allowPayAtLocation && paymentMethod === "card_to_card") {
      setPaymentMethod("pay_at_location");
    }
  }, [cardReady, settings.allowPayAtLocation, paymentMethod]);

  /* Smart Upsell: suggest cold drinks or Caesar salad if not in tray */
  const upsellItems = useMemo(() => {
    const inCartBaseIds = new Set(trayLines.map((l) => l.item.baseId || l.id));
    const candidates = [
      ...(liveMenu.drinks?.items || []),
      ...(liveMenu.salads?.items || []),
    ].filter((it) => it.available !== false && !inCartBaseIds.has(it.id));
    return candidates.slice(0, 3);
  }, [liveMenu, trayLines]);

  const orderText = useMemo(
    () => buildOrderText(trayLines, trayTotal, selectedBranch, tableNumber),
    [trayLines, trayTotal, selectedBranch, tableNumber]
  );

  const visibleOrders = useMemo(() => {
    const byCode = new Map();
    [...accountOrders, ...trackedOrders].forEach((order) => {
      if (order?.orderCode && !byCode.has(order.orderCode)) byCode.set(order.orderCode, order);
    });
    return [...byCode.values()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [accountOrders, trackedOrders]);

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

  const isValidPhone = (p) => /^09\d{9}$/.test(p) || /^0\d{9,10}$/.test(p);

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
      const cleanPhone = normalizeDigits(customerPhone).replace(/[\s-]+/g, "");
      if (!isValidPhone(cleanPhone)) {
        setErrorMsg("لطفاً شماره موبایل ۱۱ رقمی معتبر (مثلاً ۰۹۱۴...) وارد کنید.");
        return false;
      }
    } else if (orderType === "delivery") {
      if (!customerName.trim()) {
        setErrorMsg("لطفاً نام تحویل‌گیرنده را وارد کنید.");
        return false;
      }
      const cleanPhone = normalizeDigits(customerPhone).replace(/[\s-]+/g, "");
      if (!isValidPhone(cleanPhone)) {
        setErrorMsg("لطفاً شماره موبایل ۱۱ رقمی معتبر (مثلاً ۰۹۱۴...) وارد کنید.");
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
        branchId,
        orderType,
        tableNumber: normalizeDigits(tableNumber).trim(),
        customerName: customerName.trim(),
        customerPhone: normalizeDigits(customerPhone).replace(/[\s-]+/g, ""),
        address: address.trim(),
        pickupTime,
        notes: notes.trim(),
        paymentMethod,
        receiptImageDataUrl: paymentMethod === "card_to_card" ? receiptDataUrl || undefined : undefined,
        receiptRefCode:
          paymentMethod === "card_to_card" ? normalizeDigits(receiptRefCode).trim() : undefined,
        items: trayLines.map((l) => ({
          id: l.id,
          qty: l.qty,
          addonIds: l.addonIds || [],
        })),
      };

      const res = await createOrderApi(payload);
      addTrackedOrder(res.order, res.trackingToken);
      if (paymentMethod === "online_gateway") {
        // Order is saved as awaiting payment; hand off to the gateway.
        const payment = await createPaymentApi(res.order.orderCode, res.trackingToken);
        if (payment?.redirectUrl) {
          window.location.href = payment.redirectUrl;
          return;
        }
        throw new Error("اتصال به درگاه پرداخت برقرار نشد؛ سفارش شما ثبت شده و از بخش پیگیری قابل پرداخت است.");
      }
      if (customer) refreshAccountOrders();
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
        confetti({
          particleCount: 55,
          spread: 75,
          origin: { y: 0.75 },
          colors: ["#F41F2E", "#F9B934", "#FFFFFF"],
        });
      } catch {
        /* ignore */
      }
    } catch (err) {
      setErrorMsg(err.message || "خطا در ثبت سفارش");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccountAuth = async (e) => {
    e.preventDefault();
    setAccountError("");
    setAccountMessage("");
    const phone = normalizeDigits(accountPhone).replace(/[\s-]+/g, "");
    if (!/^09\d{9}$/.test(phone)) {
      setAccountError("شماره موبایل ۱۱ رقمی معتبر وارد کنید؛ مثلاً ۰۹۱۴...");
      return;
    }
    if (accountPassword.length < 6) {
      setAccountError("رمز عبور باید حداقل ۶ کاراکتر باشد.");
      return;
    }
    if (accountMode === "register" && accountName.trim().length < 2) {
      setAccountError("نام خود را وارد کنید.");
      return;
    }
    setAccountBusy(true);
    try {
      const data =
        accountMode === "register"
          ? await registerCustomer({
              name: accountName.trim(),
              phone,
              password: accountPassword,
              address: accountAddress.trim(),
            })
          : await loginCustomer({ phone, password: accountPassword });
      setAccountPassword("");
      setAccountMessage(
        accountMode === "register"
          ? "حساب شما ساخته شد؛ سفارش‌های این دستگاه هم به حسابتان وصل شدند."
          : data.attachedOrders > 0
          ? "خوش برگشتید؛ سفارش‌های این دستگاه به حسابتان وصل شدند."
          : "خوش برگشتید!"
      );
      playSound("bell");
    } catch (err) {
      if (err.code === "PHONE_ALREADY_REGISTERED") setAccountMode("login");
      setAccountError(err.message || "خطا در ورود به حساب");
    } finally {
      setAccountBusy(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setAccountError("");
    setAccountMessage("");
    if (profileName.trim().length < 2) {
      setAccountError("نام خود را وارد کنید.");
      return;
    }
    setAccountBusy(true);
    try {
      await updateCustomerProfile({
        name: profileName.trim(),
        address: profileAddress.trim(),
      });
      setCustomerName(profileName.trim());
      setAddress(profileAddress.trim());
      setAccountMessage("اطلاعات حساب ذخیره شد.");
    } catch (err) {
      setAccountError(err.message || "خطا در ذخیره اطلاعات");
    } finally {
      setAccountBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setAccountError("");
    setAccountMessage("");
    if (newPassword.length < 6) {
      setAccountError("رمز جدید باید حداقل ۶ کاراکتر باشد.");
      return;
    }
    setAccountBusy(true);
    try {
      await changeCustomerPassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setAccountMessage("رمز عبور تغییر کرد و نشست‌های دیگر بسته شدند.");
    } catch (err) {
      setAccountError(err.message || "خطا در تغییر رمز عبور");
    } finally {
      setAccountBusy(false);
    }
  };

  const handleLogout = async () => {
    setAccountBusy(true);
    setAccountError("");
    setAccountMessage("");
    try {
      await logoutCustomer();
      setAccountMode("login");
      setAccountMessage("از حساب خارج شدید. سفارش مهمان همچنان فعال است.");
    } finally {
      setAccountBusy(false);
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
      const saved = trackedTokens.find((t) => t.orderCode.toUpperCase() === normalizedCode);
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
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="absolute bottom-0 inset-x-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:inset-x-auto sm:left-6 sm:w-[480px] bg-[var(--card)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl pop-in max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="پنل سفارش و پیگیری"
      >
        {/* Top Header + Tabs */}
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[var(--line)] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-base sm:text-lg t-ink flex items-center gap-2">
              <ShoppingBag size={19} className="t-red" />
              <span>سفارش آنلاین طهرونی برگر</span>
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full brd flex items-center justify-center hover:bg-[var(--red)] hover:text-white transition-colors"
              aria-label="بستن پنل سفارش"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("cart");
                setJustOrderedCode("");
                setErrorMsg("");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "cart" ? "bg-[var(--red)] text-white shadow-md" : "t-soft hover:t-ink"
              }`}
            >
              <ShoppingBag size={14} />
              <span>سینی</span>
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
                activeTab === "track" ? "bg-[var(--red)] text-white shadow-md" : "t-soft hover:t-ink"
              }`}
            >
              <Clock size={14} />
              <span>پیگیری</span>
              {activeOrderCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("account");
                setErrorMsg("");
                setAccountError("");
              }}
              className={`py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                activeTab === "account"
                  ? "bg-[var(--red)] text-white shadow-md"
                  : "t-soft hover:t-ink"
              }`}
            >
              <UserRound size={14} />
              <span>{customer ? "حساب من" : "ورود"}</span>
            </button>
          </div>
        </div>

        {/* ===================== TAB 1: CART & CHECKOUT ===================== */}
        {activeTab === "cart" && (
          <>
            {trayLines.length === 0 ? (
              <div className="flex-1 overflow-y-auto px-5 py-12 text-center">
                <span className="text-5xl block mb-3">🍔</span>
                <p className="font-black t-ink text-base">سینی سفارشت خالیه!</p>
                <p className="t-soft text-sm mt-1">
                  از منوی داغ طهرونی برگر انتخاب کن تا سفارشت رو بفرستیم روی گریل.
                </p>
                {visibleOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("track")}
                    className="mt-5 chip rounded-xl px-4 py-2.5 text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Clock size={14} className="t-red" />
                    مشاهده وضعیت سفارش‌های قبلی ({faNum(visibleOrders.length)})
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Stepper */}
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

                <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
                  {!settings.acceptingOrders && (
                    <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs font-bold text-amber-400 flex items-center gap-2">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>ثبت سفارش آنلاین هم‌اکنون موقتاً متوقف است. لطفاً با شعبه تماس بگیرید.</span>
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

                  {/* -------- STEP 1: CART ITEMS + UPSELL -------- */}
                  {step === 1 && (
                    <div className="space-y-3">
                      {trayLines.map((l) => {
                        const unavail = l.item.available === false;
                        return (
                          <div
                            key={l.key}
                            className={`flex items-start gap-3 bg-[var(--bg-2)] rounded-2xl p-3 brd ${
                              unavail ? "opacity-60 border-red-500/50" : ""
                            }`}
                          >
                            <div className="shrink-0 mt-0.5">
                              <ItemArt item={l.item} size={48} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-black font-menu t-ink text-sm truncate">
                                {l.item.name}
                              </p>
                              {l.resolvedAddons && l.resolvedAddons.length > 0 && (
                                <p className="text-[10px] font-bold t-soft mt-0.5 leading-4">
                                  + {l.resolvedAddons.map((a) => a.name).join("، ")}
                                </p>
                              )}
                              <p className="text-[11px] font-black font-menu t-red mt-1">
                                {unavail ? "ناموجود شده (حذف کنید)" : priceLabel(l.lineTotal)}
                              </p>
                              <div className="flex items-center gap-2 mt-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    changeQty(l.key, -1);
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
                                  type="button"
                                  onClick={() => {
                                    changeQty(l.key, 1);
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
                              type="button"
                              onClick={() => {
                                removeFromTray(l.key);
                                playSound("drop");
                              }}
                              className="t-soft hover:t-red shrink-0 p-1"
                              aria-label="حذف"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        );
                      })}

                      {/* Smart Upsell Strip */}
                      {upsellItems.length > 0 && (
                        <div className="rounded-2xl bg-[var(--bg-2)]/65 border border-[var(--line)] p-3 space-y-2">
                          <span className="block text-[11px] font-black t-ink">
                            کنار برگر نوشیدنی یا سالاد هم بیاریم؟
                          </span>
                          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                            {upsellItems.map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => {
                                  addToTray(u.id);
                                  playSound("pop");
                                }}
                                className="flex items-center gap-2 bg-[var(--card)] border border-[var(--line)] hover:border-[var(--red)] rounded-xl px-2.5 py-1.5 shrink-0 transition-colors"
                              >
                                <ItemArt item={u} size={28} />
                                <div className="text-right">
                                  <span className="block text-[11px] font-extrabold t-ink leading-tight">
                                    {u.name.split(" (")[0]}
                                  </span>
                                  <span className="block text-[10px] font-black t-red font-menu">
                                    +{faNum(u.price)}
                                  </span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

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
                          placeholder="مثلاً: بدون پیاز، سس مخصوص طهرونی اضافه، کاملاً برشته..."
                          className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2 text-xs font-bold t-ink outline-none focus:border-[var(--red)] resize-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* -------- STEP 2: BRANCH + ORDER TYPE & DETAILS -------- */}
                  {step === 2 && (
                    <div className="space-y-4">
                      {customer ? (
                        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-3 flex items-center justify-between gap-3">
                          <p className="text-xs font-black text-emerald-400 flex items-center gap-1.5">
                            <UserRound size={15} />
                            {customer.name}، اطلاعات حسابت خودکار پر شد
                          </p>
                          <button
                            type="button"
                            onClick={() => setActiveTab("account")}
                            className="text-[11px] font-black t-soft hover:t-ink shrink-0"
                          >
                            حساب من
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] px-3.5 py-3 flex items-center justify-between gap-3">
                          <p className="text-[11px] font-bold t-soft leading-5">
                            حساب داری؟ وارد شو تا اسم، موبایل و آدرست خودکار پر بشه.
                            سفارش مهمان هم فعاله.
                          </p>
                          <button
                            type="button"
                            onClick={() => setActiveTab("account")}
                            className="chip rounded-xl px-3 py-2 text-[11px] font-black shrink-0 flex items-center gap-1"
                          >
                            <LogIn size={13} className="t-red" />
                            ورود
                          </button>
                        </div>
                      )}

                      {/* Branch Picker with Mini Storefront Icons */}
                      <div>
                        <p className="text-xs font-black t-ink mb-2 flex items-center gap-1.5">
                          <MapPin size={14} className="t-red" />
                          انتخاب شعبه طهرونی برگر:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {BRANCHES.map((b) => {
                            const active = branchId === b.id;
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => {
                                  setBranchId(b.id);
                                  playSound("pop");
                                }}
                                className={`flex items-center gap-2.5 p-2.5 rounded-2xl border-2 text-right transition-all ${
                                  active
                                    ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                                    : "bg-[var(--bg-2)] border-[var(--line)] t-soft hover:t-ink"
                                }`}
                              >
                                <img
                                  src={b.image}
                                  alt={b.shortName}
                                  className="w-11 h-11 rounded-xl bg-[var(--card)] border border-[var(--line)] p-1 object-contain shrink-0"
                                />
                                <div className="min-w-0">
                                  <span className="block text-xs font-black t-ink truncate">
                                    {b.shortName}
                                  </span>
                                  <span className="block text-[10px] font-bold t-soft truncate mt-0.5">
                                    {b.shortAddress}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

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
                                    ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                                    : "bg-[var(--bg-2)] border-[var(--line)] t-soft hover:t-ink"
                                }`}
                              >
                                <Icon size={19} className={active ? "t-red" : ""} />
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
                            تحویل از {selectedBranch.shortName}: {selectedBranch.address}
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

                  {/* -------- STEP 3: PAYMENT -------- */}
                  {step === 3 && (
                    <div className="space-y-3.5">
                      {paymentBlocked && (
                        <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-[11px] font-bold text-amber-400 leading-6">
                          پرداخت آنلاین هنوز توسط رستوران فعال نشده است. لطفاً تلفنی با شعبه سفارش دهید.
                        </div>
                      )}

                      {(cardReady || settings.allowPayAtLocation || gatewayReady) && (
                        <div
                          className={`grid gap-2 ${
                            [cardReady, settings.allowPayAtLocation, gatewayReady].filter(Boolean).length > 1
                              ? "grid-cols-2"
                              : "grid-cols-1"
                          }`}
                        >
                          {gatewayReady && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod("online_gateway")}
                              className={`p-2.5 rounded-xl border-2 text-xs font-black flex items-center justify-center gap-1.5 ${
                                paymentMethod === "online_gateway"
                                  ? "bg-[var(--red)]/12 border-[var(--red)] t-ink"
                                  : "bg-[var(--bg-2)] border-[var(--line)] t-soft"
                              }`}
                            >
                              <CreditCard size={15} className="t-red" />
                              <span>پرداخت آنلاین</span>
                            </button>
                          )}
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
                          <div
                            className="rounded-2xl p-4 text-white relative overflow-hidden border border-white/15 shadow-lg"
                            style={{
                              background:
                                "linear-gradient(135deg, #1b181d 0%, #3a1219 55%, #b01220 100%)",
                            }}
                          >
                            <div className="flex items-center justify-between text-[11px] opacity-85 mb-2">
                              <span className="font-bold">{settings.bankName || "کارت بانکی"}</span>
                              <span className="font-black">مبلغ قابل واریز: {priceLabel(grandTotal)}</span>
                            </div>

                            <div className="flex items-center justify-between gap-2 my-2 bg-black/25 rounded-xl px-3 py-2 border border-white/10">
                              <span className="font-black text-base sm:text-lg tracking-wider" dir="ltr">
                                {settings.cardNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyValue((settings.cardNumber || "").replace(/[^\d]/g, ""), "card")
                                }
                                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-black flex items-center gap-1 shrink-0"
                              >
                                {copiedKey === "card" ? <Check size={13} /> : <Copy size={13} />}
                                {copiedKey === "card" ? "کپی شد" : "کپی کارت"}
                              </button>
                            </div>

                            <div className="flex items-center justify-between text-xs mt-2">
                              <span className="opacity-85">
                                به نام: <strong>{settings.cardOwner}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => copyValue(String(grandTotal), "amount")}
                                className="text-[10px] underline opacity-90 hover:opacity-100"
                              >
                                {copiedKey === "amount" ? "مبلغ کپی شد ✓" : "کپی مبلغ"}
                              </button>
                            </div>
                          </div>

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
                            سفارش شما بلافاصله در آشپزخانه {selectedBranch.shortName} ثبت می‌شود و مبلغ را هنگام تحویل پرداخت می‌کنید.
                          </p>
                        </div>
                      )}

                      {/* Final Breakdown */}
                      <div className="bg-[var(--bg-2)] rounded-2xl p-3 border border-[var(--line)] space-y-1 text-xs">
                        <div className="flex justify-between t-soft font-bold">
                          <span>شعبه انتخابی:</span>
                          <span className="t-ink font-black">{selectedBranch.shortName}</span>
                        </div>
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
                          <span className="t-red font-menu">{priceLabel(grandTotal)}</span>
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
                        <span className="font-black t-red text-lg font-menu">
                          {priceLabel(trayTotal)}
                        </span>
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
                        <span>ادامه و انتخاب شعبه / تحویل</span>
                        <ChevronLeft size={17} />
                      </button>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => copyValue(orderText, "text")}
                          className="text-[11px] font-bold t-soft hover:t-ink flex items-center gap-1"
                        >
                          {copiedKey === "text" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "text" ? "لیست کپی شد!" : "کپی لیست سفارش"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            clearTray();
                            playSound("drop");
                          }}
                          className="text-[11px] font-bold t-soft hover:t-red"
                        >
                          خالی کردن سینی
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

            <form onSubmit={handleManualLookup} className="flex gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute top-1/2 right-3 -translate-y-1/2 t-soft" />
                <input
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  placeholder="کد پیگیری (مثلاً TB-7F3K2Q)"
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

            {lookupError && <p className="text-xs font-bold text-red-400">{lookupError}</p>}

            <p className="text-[11px] t-soft font-bold leading-6">
              {customer
                ? "سفارش‌های حساب شما روی هر دستگاهی که وارد شوید نمایش داده می‌شوند."
                : "جستجو با کد، فقط برای سفارش‌های همین دستگاه کار می‌کند. برای دیدن سفارش‌ها روی دستگاه‌های دیگر وارد حساب شوید."}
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
                    trackedTokens.find((t) => t.orderCode === lookupResult.orderCode)
                      ?.trackingToken || lookupResult.trackingToken
                  }
                  onUpdated={() => handleManualLookup({ preventDefault: () => {} })}
                />
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black t-ink">
                  {customer ? "سفارش‌های حساب من" : "سفارش‌های اخیر این دستگاه"}
                </h4>
                <button
                  type="button"
                  onClick={refreshTrackedOrders}
                  className="text-[11px] font-bold t-soft hover:t-red flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  بروزرسانی زنده
                </button>
              </div>

              {visibleOrders.length === 0 ? (
                <div className="text-center py-8 bg-[var(--bg-2)] rounded-2xl border border-[var(--line)]">
                  <span className="text-4xl block mb-2">📦</span>
                  <p className="text-xs font-black t-ink">
                    {customer
                      ? "هنوز سفارشی در حساب شما ثبت نشده"
                      : "هنوز سفارشی در این دستگاه ثبت نشده"}
                  </p>
                  <p className="text-[11px] t-soft mt-1">
                    می‌توانید کد پیگیری سفارش خود را در کادر بالا جستجو کنید.
                  </p>
                </div>
              ) : (
                visibleOrders.map((ord) => (
                  <TrackedOrderCard
                    key={ord.orderCode}
                    order={ord}
                    trackingToken={
                      trackedTokens.find((t) => t.orderCode === ord.orderCode)?.trackingToken ||
                      ord.trackingToken
                    }
                    onUpdated={refreshTrackedOrders}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 3: CUSTOMER ACCOUNT ===================== */}
        {activeTab === "account" && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
            {customerLoading ? (
              <div className="text-center py-12">
                <RefreshCw size={24} className="mx-auto t-red animate-spin" />
                <p className="text-xs font-black t-soft mt-3">در حال بررسی حساب...</p>
              </div>
            ) : !customer ? (
              <>
                <div className="text-center space-y-2">
                  <span className="w-14 h-14 rounded-2xl bg-[var(--red)]/12 border border-[var(--red)]/35 mx-auto flex items-center justify-center">
                    <UserRound size={27} className="t-red" />
                  </span>
                  <h4 className="font-black text-base t-ink">حساب مشتری طهرونی</h4>
                  <p className="text-[11px] t-soft font-bold leading-6">
                    با حساب، سفارش‌هات روی هر دستگاهی همراهت میان و اسم، موبایل و
                    آدرست خودکار پر می‌شه. ثبت‌نام اختیاریه و سفارش مهمان هم فعاله.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMode("login");
                      setAccountError("");
                    }}
                    className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 ${
                      accountMode === "login"
                        ? "bg-[var(--red)] text-white shadow-md"
                        : "t-soft hover:t-ink"
                    }`}
                  >
                    <LogIn size={14} />
                    ورود
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMode("register");
                      setAccountError("");
                    }}
                    className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 ${
                      accountMode === "register"
                        ? "bg-[var(--red)] text-white shadow-md"
                        : "t-soft hover:t-ink"
                    }`}
                  >
                    <UserPlus size={14} />
                    ساخت حساب
                  </button>
                </div>

                <form onSubmit={handleAccountAuth} className="space-y-3">
                  {accountMode === "register" && (
                    <div>
                      <label className="block text-xs font-black t-ink mb-1">نام شما</label>
                      <input
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value)}
                        autoComplete="name"
                        placeholder="مثلاً علی رضایی"
                        className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-black t-ink mb-1">شماره موبایل</label>
                    <input
                      value={accountPhone}
                      onChange={(e) =>
                        setAccountPhone(normalizeDigits(e.target.value).slice(0, 14))
                      }
                      inputMode="tel"
                      dir="ltr"
                      autoComplete="tel"
                      placeholder="0914..."
                      className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black t-ink mb-1">رمز عبور</label>
                    <input
                      type="password"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      inputMode="text"
                      dir="ltr"
                      autoComplete={
                        accountMode === "register" ? "new-password" : "current-password"
                      }
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="حداقل ۶ کاراکتر"
                      className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                    />
                  </div>
                  {accountMode === "register" && (
                    <div>
                      <label className="block text-xs font-black t-ink mb-1">
                        آدرس پیش‌فرض (اختیاری)
                      </label>
                      <textarea
                        rows={2}
                        value={accountAddress}
                        onChange={(e) => setAccountAddress(e.target.value)}
                        autoComplete="street-address"
                        placeholder="آدرس ارسال با پیک در اردبیل"
                        className="w-full rounded-xl brd bg-[var(--bg-2)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)] resize-none"
                      />
                    </div>
                  )}

                  {accountError && (
                    <p className="text-xs font-bold text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5">
                      {accountError}
                    </p>
                  )}
                  {accountMessage && (
                    <p className="text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2.5">
                      {accountMessage}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={accountBusy}
                    className="btn-primary w-full rounded-2xl py-3 text-sm font-black flex items-center justify-center gap-2"
                  >
                    {accountMode === "register" ? <UserPlus size={16} /> : <LogIn size={16} />}
                    {accountBusy
                      ? "لطفاً صبر کنید..."
                      : accountMode === "register"
                      ? "ساخت حساب"
                      : "ورود به حساب"}
                  </button>
                  <p className="text-[10px] t-soft font-bold leading-5 text-center">
                    رمزت رو یه جای امن نگه دار؛ فعلاً بازیابی خودکار رمز با پیامک نداریم.
                  </p>
                </form>
              </>
            ) : (
              <>
                <div className="rounded-3xl bg-[var(--bg-2)] border border-[var(--line)] p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="w-12 h-12 rounded-2xl bg-[var(--red)] text-white flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(244,31,46,0.35)]">
                      <UserRound size={24} />
                    </span>
                    <div className="min-w-0">
                      <p className="font-black text-base t-ink truncate">{customer.name}</p>
                      <p className="text-xs t-soft font-bold" dir="ltr">
                        {customer.phone}
                      </p>
                    </div>
                    <span className="mr-auto text-[10px] font-black px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 shrink-0">
                      وارد شده
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("track")}
                    className="w-full chip rounded-2xl py-2.5 text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <Clock size={14} className="t-red" />
                    مشاهده سفارش‌های من ({faNum(accountOrders.length)})
                  </button>
                </div>

                {accountError && (
                  <p className="text-xs font-bold text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5">
                    {accountError}
                  </p>
                )}
                {accountMessage && (
                  <p className="text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2.5">
                    {accountMessage}
                  </p>
                )}

                <form
                  onSubmit={handleSaveProfile}
                  className="rounded-3xl bg-[var(--bg-2)] border border-[var(--line)] p-4 space-y-3"
                >
                  <h4 className="text-xs font-black t-ink">اطلاعات سفارش</h4>
                  <div>
                    <label className="block text-[11px] font-black t-soft mb-1">نام</label>
                    <input
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      autoComplete="name"
                      className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black t-soft mb-1">
                      آدرس پیش‌فرض
                    </label>
                    <textarea
                      rows={2}
                      value={profileAddress}
                      onChange={(e) => setProfileAddress(e.target.value)}
                      autoComplete="street-address"
                      placeholder="آدرس ارسال با پیک"
                      className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-bold t-ink outline-none focus:border-[var(--red)] resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={accountBusy}
                    className="btn-primary w-full rounded-xl py-2.5 text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <Save size={14} />
                    ذخیره اطلاعات
                  </button>
                </form>

                <form
                  onSubmit={handleChangePassword}
                  className="rounded-3xl bg-[var(--bg-2)] border border-[var(--line)] p-4 space-y-3"
                >
                  <h4 className="text-xs font-black t-ink flex items-center gap-1.5">
                    <KeyRound size={14} className="t-red" />
                    تغییر رمز عبور
                  </h4>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    inputMode="text"
                    dir="ltr"
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="رمز فعلی"
                    className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    inputMode="text"
                    dir="ltr"
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="رمز جدید، حداقل ۶ کاراکتر"
                    className="w-full rounded-xl brd bg-[var(--card)] px-3 py-2.5 text-xs font-black t-ink text-center outline-none focus:border-[var(--red)]"
                  />
                  <button
                    type="submit"
                    disabled={accountBusy || !currentPassword || !newPassword}
                    className="chip w-full rounded-xl py-2.5 text-xs font-black"
                  >
                    تغییر رمز
                  </button>
                </form>

                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={handleLogout}
                  className="w-full rounded-2xl border border-red-500/40 bg-red-500/10 text-red-400 py-3 text-xs font-black flex items-center justify-center gap-1.5"
                >
                  <LogOut size={15} />
                  خروج از حساب
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
