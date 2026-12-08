import { Beef, Flame, UtensilsCrossed } from "lucide-react";
import SectionTitle from "./SectionTitle.jsx";

const FACTS = [
  {
    icon: <Beef size={25} />,
    title: "بیف ۱۵۰ گرمی دست‌ساز روزانه",
    text: "هر برگر با ۱۵۰ گرم گوشت گوساله تازه و دست‌ساز آماده می‌شه؛ بدون مواد فریزری و آماده.",
  },
  {
    icon: <Flame size={25} />,
    title: "گریل داغ با نان رومالی تازه",
    text: "گوشت و فیله‌های مرغ مرینت‌شده روی گریل داغ پخته می‌شن و داخل نان رومالی تازه و برشته سرو می‌شن.",
  },
  {
    icon: <UtensilsCrossed size={25} />,
    title: "سس مخصوص طهرونی و امریکن سس",
    text: "ترکیب اختصاصی سس‌های دست‌ساز ما در کنار پنیر گودا، موزارلا، بیکن و پپرونی ۹۰٪ طعم امضادار طهرونی رو می‌سازه.",
  },
];

export default function StorySection() {
  return (
    <section id="story" className="py-14 px-4">
      <div className="max-w-5xl mx-auto">
        <SectionTitle
          kicker="اولین برگر شاپ تخصصی در استان اردبیل"
          title={
            <>
              چرا <span className="hl hl-ink">طهرونی برگر</span>؟
            </>
          }
          sub="کیفیت ثابت مواد اولیه، گوشت ۱۵۰ گرمی دست‌ساز و دو شعبه در دسترس در شهرک آزادی اردبیل"
        />

        <div className="grid sm:grid-cols-3 gap-5">
          {FACTS.map((f, i) => (
            <div key={i} className="pop-card pop-card-interactive p-6 text-center">
              <span className="w-14 h-14 mx-auto rounded-2xl bg-[var(--red)]/12 border border-[var(--red)]/30 t-red flex items-center justify-center mb-4">
                {f.icon}
              </span>
              <h3 className="font-black t-ink text-base mb-2">{f.title}</h3>
              <p className="text-xs sm:text-sm t-soft leading-7">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
