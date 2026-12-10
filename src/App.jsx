import { useState } from "react";
import { ShoppingBag, ChevronLeft } from "lucide-react";
import { useStore } from "./context/StoreContext.jsx";
import { faNum, priceLabel } from "./data/menuData.js";
import Navbar from "./components/Navbar.jsx";
import Hero from "./components/Hero.jsx";
import Marquee from "./components/Marquee.jsx";
import BloodMeter from "./components/BloodMeter.jsx";
import SignatureBurger from "./components/SignatureBurger.jsx";
import MenuSection from "./components/MenuSection.jsx";
import MenuItemModal from "./components/MenuItemModal.jsx";
import StorySection from "./components/StorySection.jsx";
import ContactSection from "./components/ContactSection.jsx";
import Footer from "./components/Footer.jsx";
import OrderTray from "./components/OrderTray.jsx";

function MobileCartBar({ onOpenTray }) {
  const { trayCount, trayTotal } = useStore();
  if (trayCount === 0) return null;

  return (
    <div className="fixed bottom-3 inset-x-3 z-40 sm:hidden">
      <button
        type="button"
        onClick={() => onOpenTray("cart")}
        className="w-full btn-primary rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-2xl"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-white/18 flex items-center justify-center relative">
            <ShoppingBag size={18} />
            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--gold)] text-[#1a1410] text-[10px] font-black flex items-center justify-center">
              {faNum(trayCount)}
            </span>
          </span>
          <span className="font-black text-sm">تکمیل سفارش</span>
        </div>
        <div className="flex items-center gap-1 font-black font-menu text-sm">
          <span>{priceLabel(trayTotal)}</span>
          <ChevronLeft size={17} />
        </div>
      </button>
    </div>
  );
}

function PaymentResultBanner() {
  const params = new URLSearchParams(window.location.search);
  if (window.location.pathname !== "/payment/result") return null;
  const status = params.get("status");
  const code = params.get("code");
  const messages = {
    success: `پرداخت شما با موفقیت انجام شد${code ? ` — کد سفارش ${code}` : ""}. سفارش در صف آماده‌سازی است.`,
    failed: `پرداخت انجام نشد${code ? ` — سفارش ${code} همچنان در انتظار پرداخت است` : ""}. می‌توانید دوباره از بخش پیگیری تلاش کنید.`,
    unavailable: "درگاه پرداخت آنلاین هنوز فعال نشده است.",
  };
  return (
    <div className="fixed top-20 inset-x-3 z-50 mx-auto max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--bg-2)] p-4 text-center text-sm font-black t-ink shadow-2xl">
      {messages[status] || messages.unavailable}
      <a href="/" className="mt-2 block text-xs t-red underline">بازگشت به سایت</a>
    </div>
  );
}

export default function App() {
  const [trayState, setTrayState] = useState({ open: false, tab: "cart" });
  const [selectedItem, setSelectedItem] = useState(null);

  const openTray = (tab = "cart") => {
    setTrayState({ open: true, tab: typeof tab === "string" ? tab : "cart" });
  };

  return (
    <div className="min-h-screen bg-app">
      <Navbar onOpenTray={openTray} />
      <PaymentResultBanner />

      <main className="relative z-[1]">
        <Hero />
        <Marquee />
        <BloodMeter onOpenItem={setSelectedItem} />
        <MenuSection onOpenItem={setSelectedItem} />
        <div className="diner-check-strip" aria-hidden="true" />
        <SignatureBurger />
        <StorySection />
        <div className="diner-check-strip" aria-hidden="true" />
        <ContactSection />
      </main>

      <Footer />

      <MobileCartBar onOpenTray={openTray} />
      <MenuItemModal item={selectedItem} onClose={() => setSelectedItem(null)} />
      <OrderTray
        open={trayState.open}
        initialTab={trayState.tab}
        onClose={() => setTrayState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
