/* آیکون و شکل بصری هر آیتم منو — عکس، ایموجی غذا یا SVG اختصاصی */

function BurgerArt({ item, size = 96, className = "" }) {
  const { extra, sauce, patty } = item?.art || {};
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <ellipse cx="60" cy="38" rx="42" ry="26" fill="#E8A94F" />
      <ellipse cx="60" cy="30" rx="40" ry="18" fill="#F3C274" />
      <circle cx="44" cy="26" r="2.4" fill="#FFF3D6" />
      <circle cx="62" cy="22" r="2.4" fill="#FFF3D6" />
      <circle cx="78" cy="28" r="2.4" fill="#FFF3D6" />
      <path d="M18 55 Q30 48 42 55 T66 55 T90 55 T102 55 L98 62 L22 62 Z" fill="#6CC24A" />
      <rect x="30" y="62" width="60" height="7" rx="3.5" fill="#E5192D" />
      <path d="M26 70 L94 70 L94 74 Q88 84 80 74 Q74 86 64 74 Q58 82 50 74 Q42 86 34 74 L26 74 Z" fill="#FFB800" />
      <ellipse cx="60" cy="86" rx="40" ry="11" fill="#5A2F18" />
      <ellipse cx="60" cy="83" rx="36" ry="8" fill="#6E3B21" />
      <path d="M20 98 Q60 88 100 98 Q100 110 60 110 Q20 110 20 98 Z" fill="#E8A94F" />
      {sauce && <path d="M34 92 Q60 86 86 92" stroke={sauce} strokeWidth="4" fill="none" strokeLinecap="round" />}
      {extra === "bacon" && (
        <g stroke="#B4551F" strokeWidth="3" strokeLinecap="round">
          <path d="M32 76 L88 76" strokeDasharray="8 4" />
          <path d="M36 80 L84 80" strokeDasharray="6 5" />
        </g>
      )}
      {extra === "mushroom" && (
        <g fill="#C9A87C">
          <circle cx="42" cy="72" r="4" />
          <circle cx="72" cy="74" r="4.5" />
          <circle cx="58" cy="70" r="3.5" />
        </g>
      )}
      {extra === "chili" && (
        <g fill="#FF7A3C">
          <path d="M40 66 q6 -8 12 -2 q-6 2 -12 2" />
          <path d="M70 68 q6 -8 12 -2 q-6 2 -12 2" />
        </g>
      )}
      {patty === "chicken" && (
        <ellipse cx="60" cy="86" rx="40" ry="11" fill="#E9B44C" />
      )}
    </svg>
  );
}

function FriesArt({ item, size = 96, className = "" }) {
  const { extra } = item?.art || {};
  const boxFill = "#E5192D";
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <g>
        <rect x="40" y="18" width="9" height="60" rx="4" fill="#FFD76E" transform="rotate(-8 44 48)" />
        <rect x="55" y="12" width="9" height="66" rx="4" fill="#FFDD87" />
        <rect x="70" y="16" width="9" height="62" rx="4" fill="#FFD76E" transform="rotate(7 74 47)" />
        <rect x="48" y="26" width="9" height="52" rx="4" fill="#F3C862" transform="rotate(3 52 52)" />
        <rect x="62" y="24" width="9" height="54" rx="4" fill="#F3C862" transform="rotate(-4 66 51)" />
      </g>
      <path d="M30 60 L90 60 L96 108 L24 108 Z" fill={boxFill} stroke="#142850" strokeWidth="3" strokeLinejoin="round" />
      <path d="M30 60 L90 60 L91.5 72 L28.5 72 Z" fill="#C1121F" />
      <text x="60" y="94" textAnchor="middle" fontSize="15" fontWeight="900" fill="#FFF9F2" fontFamily="Vazirmatn">GUYS</text>
      {extra === "cheese" && <path d="M40 58 Q60 44 80 58 L76 60 L44 60 Z" fill="#FFB800" />}
      {extra === "bacon" && (
        <g stroke="#B4551F" strokeWidth="4" strokeLinecap="round">
          <path d="M38 54 L74 46" strokeDasharray="10 5" />
          <path d="M48 56 L86 50" strokeDasharray="8 6" />
        </g>
      )}
      {extra === "chicken" && (
        <g fill="#E9B44C">
          <circle cx="40" cy="52" r="6" />
          <circle cx="82" cy="54" r="6" />
          <circle cx="60" cy="46" r="7" />
          <circle cx="60" cy="46" r="3" fill="#C98F2E" />
        </g>
      )}
    </svg>
  );
}

function ShakeArt({ item, size = 96, className = "" }) {
  const { flavor } = item?.art || {};
  const liquid =
    flavor === "choco" ? "#6E3B21" : flavor === "strawberry" ? "#FF8FA3" : "#FFF3D6";
  const drip =
    flavor === "choco" ? "#4E2A15" : flavor === "strawberry" ? "#E55373" : "#F5E6C4";
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <rect x="66" y="6" width="7" height="34" rx="3.5" fill="#E5192D" transform="rotate(12 69 23)" />
      <path d="M42 44 Q46 26 60 30 Q74 26 78 44 Q72 52 60 50 Q48 52 42 44 Z" fill="#FFF9F2" stroke="#E9DCC3" strokeWidth="2" />
      <circle cx="60" cy="24" r="5" fill="#E5192D" />
      <path d="M60 20 Q62 14 68 14" stroke="#4CAF50" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M38 50 L82 50 L76 108 L44 108 Z" fill={liquid} stroke="#142850" strokeWidth="3" strokeLinejoin="round" />
      <path d="M40 58 L80 58 L79.5 62 L40.5 62 Z" fill={drip} />
      <path d="M46 62 L49 100" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" />
      {flavor === "choco" && (
        <g fill="#3B1F0E">
          <circle cx="54" cy="42" r="2.5" />
          <circle cx="64" cy="38" r="2.5" />
          <circle cx="60" cy="46" r="2.5" />
        </g>
      )}
    </svg>
  );
}

function DrinkArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <rect x="65" y="8" width="7" height="38" rx="3.5" fill="#E5192D" transform="rotate(14 68 27)" />
      <path d="M36 38 L84 38 L78 108 L42 108 Z" fill="#2A0F14" stroke="#142850" strokeWidth="3" strokeLinejoin="round" />
      <path d="M34 34 L86 34 L84 44 L36 44 Z" fill="#FFF9F2" stroke="#142850" strokeWidth="2.5" />
      <rect x="46" y="48" width="12" height="12" rx="3" fill="#90E0EF" opacity="0.85" transform="rotate(-12 52 54)" />
      <rect x="62" y="54" width="11" height="11" rx="3" fill="#CAF0F8" opacity="0.85" transform="rotate(15 67 59)" />
      <circle cx="56" cy="84" r="3" fill="#FFB703" opacity="0.7" />
      <circle cx="66" cy="76" r="2" fill="#FFB703" opacity="0.7" />
      <path d="M46 58 L49 98" stroke="#fff" strokeOpacity="0.4" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function ChickenArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <ellipse cx="44" cy="48" rx="16" ry="20" fill="#E59A2E" transform="rotate(-18 44 48)" />
      <ellipse cx="75" cy="46" rx="16" ry="20" fill="#D4841D" transform="rotate(16 75 46)" />
      <ellipse cx="60" cy="42" rx="17" ry="22" fill="#F2AA3D" />
      <circle cx="56" cy="36" r="2.5" fill="#C47112" />
      <circle cx="65" cy="44" r="2" fill="#C47112" />
      <path d="M26 58 L94 58 L88 106 L32 106 Z" fill="#E5192D" stroke="#142850" strokeWidth="3" strokeLinejoin="round" />
      <path d="M27 58 L93 58 L92 69 L28 69 Z" fill="#FFB800" />
      <text x="60" y="92" textAnchor="middle" fontSize="14" fontWeight="900" fill="#FFF9F2" fontFamily="Vazirmatn">GUYS</text>
    </svg>
  );
}

function SandwichArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <rect x="16" y="42" width="88" height="40" rx="20" fill="#E8A94F" stroke="#142850" strokeWidth="2.5" />
      <rect x="20" y="54" width="80" height="16" rx="8" fill="#B83B28" />
      <path d="M24 62 Q34 54 44 62 T64 62 T84 62 T96 62" stroke="#FFB800" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M24 52 Q36 46 48 52 T72 52 T96 52" stroke="#6CC24A" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function SauceArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <ellipse cx="60" cy="48" rx="34" ry="12" fill="#E5192D" stroke="#142850" strokeWidth="2.5" />
      <path d="M26 48 L36 86 Q60 96 84 86 L94 48" fill="#FFF9F2" stroke="#142850" strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="60" cy="48" rx="30" ry="9" fill="#E5192D" />
      <path d="M44 48 Q56 42 74 48" stroke="#FFB800" strokeWidth="3" fill="none" strokeLinecap="round" />
      <text x="60" y="74" textAnchor="middle" fontSize="11" fontWeight="900" fill="#E5192D" fontFamily="Vazirmatn">SAUCE</text>
    </svg>
  );
}

export default function ItemArt({ item, size = 96, className = "" }) {
  if (item?.image) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center shrink-0 select-none ${className}`}
      >
        <img
          src={item.image}
          alt={item.name || "محصول"}
          style={{ maxWidth: size, maxHeight: size }}
          className="w-full h-full object-contain rounded-xl transition-transform duration-300 hover:scale-105 filter drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)] select-none"
          loading="lazy"
          draggable={false}
        />
      </div>
    );
  }

  if (item?.icon) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center shrink-0 select-none transition-transform duration-300 hover:scale-105 ${className}`}
        aria-hidden="true"
      >
        <span
          style={{ fontSize: `${Math.round(size * 0.66)}px`, lineHeight: 1 }}
          className="filter drop-shadow-[0_6px_14px_rgba(0,0,0,0.3)]"
        >
          {item.icon}
        </span>
      </div>
    );
  }

  const kind = item?.art?.kind || "burger";
  if (kind === "fries") return <FriesArt item={item} size={size} className={className} />;
  if (kind === "shake") return <ShakeArt item={item} size={size} className={className} />;
  if (kind === "drink") return <DrinkArt size={size} className={className} />;
  if (kind === "chicken") return <ChickenArt size={size} className={className} />;
  if (kind === "sandwich") return <SandwichArt size={size} className={className} />;
  if (kind === "sauce") return <SauceArt size={size} className={className} />;
  return <BurgerArt item={item} size={size} className={className} />;
}
