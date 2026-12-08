import { Instagram, Phone, MapPin } from "lucide-react";
import { BRAND, BRANCHES } from "../data/menuData.js";

function currentPersianYear() {
  try {
    return new Intl.DateTimeFormat("fa-IR", { year: "numeric" }).format(new Date());
  } catch {
    return "۱۴۰۵";
  }
}

export default function Footer() {
  const yearFa = currentPersianYear();

  return (
    <footer className="pt-10 pb-24 sm:pb-10 px-4 border-t-[1.5px] border-[var(--line)] bg-[var(--bg-2)]/50">
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-[var(--red)]/30 shrink-0">
            <img src="/logo.webp" alt="طهرونی برگر" className="w-full h-full object-cover" />
          </span>
          <div>
            <p className="font-black t-ink text-base leading-tight">
              طهرونی <span className="t-red">برگر</span>
            </p>
            <p className="text-[11px] t-soft font-bold mt-0.5">{BRAND.slogan}</p>
          </div>
        </div>

        {/* Branch Quick Contacts */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {BRANCHES.map((b) => (
            <a
              key={b.id}
              href={`tel:${b.phone}`}
              className="chip rounded-full px-3.5 py-2 flex items-center gap-1.5 text-xs font-extrabold"
            >
              <Phone size={14} className="t-red shrink-0" />
              <span>{b.shortName}:</span>
              <span dir="ltr" className="t-ink font-black">
                {b.phoneDisplay}
              </span>
            </a>
          ))}

          {BRAND.instagram && (
            <a
              href={`https://instagram.com/${BRAND.instagram}`}
              target="_blank"
              rel="noreferrer"
              className="chip rounded-full w-10 h-10 flex items-center justify-center"
              aria-label="اینستاگرام طهرونی برگر"
              title={`@${BRAND.instagram}`}
            >
              <Instagram size={18} />
            </a>
          )}

          <a
            href="#contact"
            className="chip rounded-full w-10 h-10 flex items-center justify-center"
            aria-label="آدرس شعبه‌ها"
            title="آدرس شعبه‌ها"
          >
            <MapPin size={18} />
          </a>
        </div>
      </div>

      <p className="text-center text-xs t-soft mt-8 font-bold">
        © {yearFa} طهرونی برگر اردبیل — تمامی حقوق محفوظ است
      </p>
    </footer>
  );
}
