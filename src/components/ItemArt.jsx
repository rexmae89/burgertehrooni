/* آیکون و شکل بصری هر آیتم منو — عکس، ایموجی غذا یا SVG اختصاصی طهرونی برگر */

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
      <rect x="30" y="62" width="60" height="7" rx="3.5" fill="#D91B2B" />
      <path d="M26 70 L94 70 L94 74 Q88 84 80 74 Q74 86 64 74 Q58 82 50 74 Q42 86 34 74 L26 74 Z" fill="#F5A623" />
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

function SaladArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      {/* Fresh crisp lettuce leaves */}
      <circle cx="40" cy="56" r="19" fill="#4CAF50" />
      <circle cx="60" cy="48" r="22" fill="#66BB6A" />
      <circle cx="80" cy="56" r="19" fill="#43A047" />
      <circle cx="50" cy="60" r="17" fill="#81C784" />
      <circle cx="72" cy="60" r="16" fill="#66BB6A" />
      {/* Grilled chicken strips */}
      <rect x="40" y="44" width="24" height="9" rx="4.5" fill="#D9913B" transform="rotate(-14 52 48)" />
      <rect x="56" y="50" width="26" height="9" rx="4.5" fill="#C77D2A" transform="rotate(10 69 54)" />
      {/* Grill marks */}
      <path d="M46 45 L49 52 M54 43 L57 50" stroke="#7A4414" strokeWidth="1.8" strokeLinecap="round" />
      {/* Cherry tomatoes */}
      <circle cx="34" cy="58" r="5.5" fill="#E53935" />
      <circle cx="85" cy="56" r="5" fill="#E53935" />
      <circle cx="63" cy="39" r="4.5" fill="#EF5350" />
      {/* Croutons & olives */}
      <rect x="44" y="58" width="8" height="8" rx="2" fill="#F3C274" transform="rotate(15 48 62)" />
      <rect x="70" y="41" width="7" height="7" rx="2" fill="#E8A94F" transform="rotate(-12 73 44)" />
      <circle cx="56" cy="62" r="3.2" fill="#2B2628" />
      <circle cx="77" cy="62" r="3" fill="#2B2628" />
      {/* Creamy Caesar dressing drizzle */}
      <path d="M38 54 Q52 46 66 56 T84 52" stroke="#FFF8E7" strokeWidth="2.8" fill="none" strokeLinecap="round" opacity="0.9" />
      {/* Bowl */}
      <path d="M18 66 Q18 102 60 102 Q102 102 102 66 Z" fill="#1E1B1F" stroke="#D91B2B" strokeWidth="3" />
      <path d="M24 72 H96" stroke="#D91B2B" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
      <ellipse cx="60" cy="103" rx="22" ry="4" fill="#111" opacity="0.45" />
    </svg>
  );
}

function FriesArt({ item, size = 96, className = "" }) {
  const { extra } = item?.art || {};
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <g>
        <rect x="40" y="18" width="9" height="60" rx="4" fill="#FFD76E" transform="rotate(-8 44 48)" />
        <rect x="55" y="12" width="9" height="66" rx="4" fill="#FFDD87" />
        <rect x="70" y="16" width="9" height="62" rx="4" fill="#FFD76E" transform="rotate(7 74 47)" />
        <rect x="48" y="26" width="9" height="52" rx="4" fill="#F3C862" transform="rotate(3 52 52)" />
        <rect x="62" y="24" width="9" height="54" rx="4" fill="#F3C862" transform="rotate(-4 66 51)" />
      </g>
      <path d="M30 60 L90 60 L96 108 L24 108 Z" fill="#D91B2B" stroke="#1A1719" strokeWidth="3" strokeLinejoin="round" />
      <path d="M30 60 L90 60 L91.5 72 L28.5 72 Z" fill="#B01220" />
      <text x="60" y="93" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFF9F2" fontFamily="Vazirmatn">TEHROONI</text>
      {extra === "cheese" && <path d="M40 58 Q60 44 80 58 L76 60 L44 60 Z" fill="#F5A623" />}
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
      <rect x="66" y="6" width="7" height="34" rx="3.5" fill="#D91B2B" transform="rotate(12 69 23)" />
      <path d="M42 44 Q46 26 60 30 Q74 26 78 44 Q72 52 60 50 Q48 52 42 44 Z" fill="#FFF9F2" stroke="#E9DCC3" strokeWidth="2" />
      <circle cx="60" cy="24" r="5" fill="#D91B2B" />
      <path d="M60 20 Q62 14 68 14" stroke="#4CAF50" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M38 50 L82 50 L76 108 L44 108 Z" fill={liquid} stroke="#1A1719" strokeWidth="3" strokeLinejoin="round" />
      <path d="M40 58 L80 58 L79.5 62 L40.5 62 Z" fill={drip} />
      <path d="M46 62 L49 100" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function DrinkArt({ item, size = 96, className = "" }) {
  const variant = item?.art?.variant || "cola";

  if (variant === "water") {
    return (
      <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
        <rect x="49" y="14" width="22" height="10" rx="3" fill="#0284C7" />
        <path d="M48 24 L72 24 L78 40 L78 102 Q78 108 72 108 L48 108 Q42 108 42 102 L42 40 Z" fill="#BAE6FD" stroke="#0369A1" strokeWidth="2.5" />
        <rect x="43" y="54" width="34" height="24" fill="#0EA5E9" opacity="0.85" />
        <text x="60" y="70" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#FFFFFF" fontFamily="Vazirmatn">WATER</text>
        <path d="M49 42 L49 98" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (variant === "doogh") {
    return (
      <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
        <path d="M36 32 L84 32 L78 106 L42 106 Z" fill="#F8FAFC" stroke="#1E293B" strokeWidth="2.5" strokeLinejoin="round" />
        <ellipse cx="60" cy="32" rx="24" ry="6" fill="#E2E8F0" stroke="#1E293B" strokeWidth="2.5" />
        <path d="M40 48 L80 48 L77 84 L43 84 Z" fill="#16A34A" opacity="0.9" />
        <text x="60" y="70" textAnchor="middle" fontSize="11" fontWeight="900" fill="#FFFFFF" fontFamily="Vazirmatn">DOOGH</text>
        <circle cx="52" cy="40" r="2.2" fill="#22C55E" />
        <circle cx="68" cy="41" r="1.8" fill="#16A34A" />
      </svg>
    );
  }

  // Soda can (Sprite / Coca Zero)
  const isSprite = variant === "sprite";
  const bodyColor = isSprite ? "#15803D" : "#18181B";
  const accentColor = isSprite ? "#FACC15" : "#E11D48";
  const label = isSprite ? "SPRITE" : "ZERO";

  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <rect x="38" y="22" width="44" height="84" rx="10" fill={bodyColor} stroke="#27272A" strokeWidth="2.5" />
      <ellipse cx="60" cy="24" rx="18" ry="4.5" fill="#D4D4D8" stroke="#52525B" strokeWidth="2" />
      <rect x="39" y="50" width="42" height="26" fill={accentColor} />
      <text x="60" y="67" textAnchor="middle" fontSize="10.5" fontWeight="900" fill={isSprite ? "#14532D" : "#FFFFFF"} fontFamily="Vazirmatn">
        {label}
      </text>
      <path d="M46 32 L46 96" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

function ChickenArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <ellipse cx="44" cy="48" rx="16" ry="20" fill="#E59A2E" transform="rotate(-18 44 48)" />
      <ellipse cx="75" cy="46" rx="16" ry="20" fill="#D4841D" transform="rotate(16 75 46)" />
      <ellipse cx="60" cy="42" rx="17" ry="22" fill="#F2AA3D" />
      <path d="M26 58 L94 58 L88 106 L32 106 Z" fill="#D91B2B" stroke="#1A1719" strokeWidth="3" strokeLinejoin="round" />
      <path d="M27 58 L93 58 L92 69 L28 69 Z" fill="#F5A623" />
      <text x="60" y="92" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFF9F2" fontFamily="Vazirmatn">TEHROONI</text>
    </svg>
  );
}

function SandwichArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <rect x="16" y="42" width="88" height="40" rx="20" fill="#E8A94F" stroke="#1A1719" strokeWidth="2.5" />
      <rect x="20" y="54" width="80" height="16" rx="8" fill="#B83B28" />
      <path d="M24 62 Q34 54 44 62 T64 62 T84 62 T96 62" stroke="#F5A623" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M24 52 Q36 46 48 52 T72 52 T96 52" stroke="#6CC24A" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function SauceArt({ size = 96, className = "" }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} style={{ direction: "ltr" }}>
      <ellipse cx="60" cy="48" rx="34" ry="12" fill="#D91B2B" stroke="#1A1719" strokeWidth="2.5" />
      <path d="M26 48 L36 86 Q60 96 84 86 L94 48" fill="#FFF9F2" stroke="#1A1719" strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="60" cy="48" rx="30" ry="9" fill="#D91B2B" />
      <path d="M44 48 Q56 42 74 48" stroke="#F5A623" strokeWidth="3" fill="none" strokeLinecap="round" />
      <text x="60" y="74" textAnchor="middle" fontSize="11" fontWeight="900" fill="#D91B2B" fontFamily="Vazirmatn">SAUCE</text>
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
          className="w-full h-full object-contain rounded-xl transition-transform duration-300 group-hover:scale-105 filter drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)] select-none"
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
        className={`flex items-center justify-center shrink-0 select-none transition-transform duration-300 group-hover:scale-105 ${className}`}
        aria-hidden="true"
      >
        <span
          style={{ fontSize: `${Math.round(size * 0.64)}px`, lineHeight: 1 }}
          className="filter drop-shadow-[0_6px_14px_rgba(0,0,0,0.28)]"
        >
          {item.icon}
        </span>
      </div>
    );
  }

  const kind = item?.art?.kind || "burger";
  if (kind === "salad") return <SaladArt size={size} className={className} />;
  if (kind === "fries") return <FriesArt item={item} size={size} className={className} />;
  if (kind === "shake") return <ShakeArt item={item} size={size} className={className} />;
  if (kind === "drink") return <DrinkArt item={item} size={size} className={className} />;
  if (kind === "chicken") return <ChickenArt size={size} className={className} />;
  if (kind === "sandwich") return <SandwichArt size={size} className={className} />;
  if (kind === "sauce") return <SauceArt size={size} className={className} />;
  return <BurgerArt item={item} size={size} className={className} />;
}
