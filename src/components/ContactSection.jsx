import { Phone, Instagram, Clock, Navigation, MapPin } from "lucide-react";
import { BRAND, BRANCHES, faNum } from "../data/menuData.js";
import { useStore } from "../context/StoreContext.jsx";
import SectionTitle from "./SectionTitle.jsx";

export default function ContactSection() {
  const { isOpen, settings } = useStore();
  const openH = settings?.hours?.open ?? BRAND.hours.open;
  const closeH = settings?.hours?.close ?? BRAND.hours.close;

  return (
    <section id="contact" className="py-16 px-4 relative overflow-hidden">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 30%, color-mix(in srgb, var(--red) 8%, transparent), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="max-w-5xl mx-auto relative">
        <SectionTitle
          kicker={isOpen ? "اکنون آماده پذیرایی در هر دو شعبه" : "خارج از ساعت کاری"}
          title={
            <>
              شعبه‌های <span className="hl hl-ink">طهرونی برگر</span> در اردبیل
            </>
          }
          sub={`همه‌روزه از ساعت ${faNum(openH)} الی ${faNum(closeH)} میزبان شما هستیم`}
        />

        {/* Two Branch Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {BRANCHES.map((branch) => (
            <div
              key={branch.id}
              className="pop-card overflow-hidden flex flex-col justify-between"
            >
              {/* Classic diner awning stripe */}
              <div className="diner-awning-bar" aria-hidden="true" />

              <div className="p-5 sm:p-6 space-y-5 flex-1 flex flex-col justify-between">
                {/* Header: Branch Name & Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black text-lg t-ink">{branch.name}</h3>
                    <span className="inline-block mt-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[var(--red)]/12 t-red border border-[var(--red)]/25">
                      {branch.badge}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold t-soft bg-[var(--bg-2)] border border-[var(--line)] rounded-full px-2.5 py-1 shrink-0">
                    <Clock size={12} className="t-red" />
                    <span>
                      {faNum(openH)}–{faNum(closeH)}
                    </span>
                  </div>
                </div>

                {/* Small Branch Exterior Thumbnail Icon right before Address */}
                <div className="flex items-center gap-3.5 rounded-2xl bg-[var(--bg-2)] border border-[var(--line)] p-3">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[var(--card)] border border-[var(--line)] p-1.5 flex items-center justify-center shrink-0 shadow-sm">
                    <img
                      src={branch.image}
                      alt={`نمای ${branch.name}`}
                      className="w-full h-full object-contain drop-shadow"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[11px] font-extrabold t-red flex items-center gap-1 mb-1">
                      <MapPin size={12} />
                      آدرس شعبه:
                    </span>
                    <p className="font-black t-ink text-xs sm:text-sm leading-6">
                      {branch.address}
                    </p>
                  </div>
                </div>

                {/* Branch Phone + Navigation Buttons */}
                <div className="space-y-2.5 pt-1">
                  <a
                    href={`tel:${branch.phone}`}
                    className="btn-primary w-full rounded-2xl px-4 py-3 font-extrabold text-sm flex items-center justify-center gap-2"
                    dir="ltr"
                  >
                    <Phone size={16} />
                    <span>{branch.phoneDisplay}</span>
                  </a>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={branch.baladUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="chip rounded-xl px-3 py-2.5 font-extrabold flex items-center justify-center gap-1.5 text-xs"
                    >
                      <Navigation size={14} className="t-red" />
                      مسیریابی بلد
                    </a>
                    <a
                      href={branch.neshanUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="chip rounded-xl px-3 py-2.5 font-extrabold flex items-center justify-center gap-1.5 text-xs"
                    >
                      <Navigation size={14} className="t-red" />
                      مسیریابی نشان
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Instagram Strip */}
        {BRAND.instagram && (
          <div className="mt-6 text-center">
            <a
              href={`https://instagram.com/${BRAND.instagram}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2.5 chip rounded-2xl px-6 py-3 font-extrabold text-sm hover:border-[var(--red)]"
            >
              <Instagram size={18} className="t-red" />
              <span>اینستاگرام رسمی طهرونی برگر:</span>
              <span dir="ltr" className="t-red font-black">
                @{BRAND.instagram}
              </span>
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
