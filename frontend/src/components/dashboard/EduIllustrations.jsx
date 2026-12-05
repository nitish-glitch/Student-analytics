export function HeroRobotIllustration() {
  return (
    <svg
      viewBox="0 0 280 180"
      className="h-40 w-64 shrink-0 select-none sm:h-44 sm:w-72"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="robotBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E0E7FF" />
        </linearGradient>
        <linearGradient id="capGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>

      {/* Floating Card: Open Book */}
      <g transform="translate(18, 52) rotate(-10)">
        <rect width="46" height="40" rx="10" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.35)" />
        <path
          d="M12 13h9c1.5 0 2 1 2 2v12c-.8-.6-1.6-.9-2.5-.9H12V13zm22 0h-9c-1.5 0-2 1-2 2v12c.8-.6 1.6-.9 2.5-.9H34V13z"
          fill="#FFFFFF"
        />
      </g>

      {/* Floating Card: Chart */}
      <g transform="translate(88, 22) rotate(8)">
        <rect width="42" height="36" rx="10" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.35)" />
        <path d="M10 25v-5M17 25v-9M24 25v-7M31 25v-12" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" />
        <path d="M9 17l7-5 7 3 8-7" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Floating Card: Target */}
      <g transform="translate(220, 44) rotate(8)">
        <circle cx="22" cy="22" r="20" fill="rgba(255,255,255,0.2)" stroke="rgba(255,255,255,0.35)" />
        <circle cx="22" cy="22" r="12" fill="#EC4899" />
        <circle cx="22" cy="22" r="7" fill="#FFFFFF" />
        <circle cx="22" cy="22" r="3" fill="#EC4899" />
      </g>

      {/* Robot */}
      <g transform="translate(115, 22)">
        {/* Graduation Cap */}
        <polygon points="56,6 98,20 56,34 14,20" fill="url(#capGrad)" />
        <rect x="34" y="25" width="44" height="12" rx="4" fill="#1E293B" />
        <path d="M92 22v18" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="92" cy="42" r="3" fill="#FBBF24" />

        {/* Head */}
        <rect x="20" y="34" width="72" height="52" rx="22" fill="url(#robotBody)" />
        <rect x="29" y="44" width="54" height="32" rx="14" fill="#0F172A" />
        {/* Eyes & Smile */}
        <circle cx="44" cy="57" r="4.5" fill="#38BDF8" />
        <circle cx="68" cy="57" r="4.5" fill="#38BDF8" />
        <path d="M49 66c3.5 3 10.5 3 14 0" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />

        {/* Body */}
        <rect x="24" y="89" width="64" height="56" rx="22" fill="url(#robotBody)" />
        <circle cx="56" cy="116" r="10" fill="#E0E7FF" />
        <circle cx="56" cy="116" r="5" fill="#6366F1" />

        {/* Book in hands */}
        <g transform="translate(-8, 102) rotate(-14)">
          <rect x="0" y="6" width="32" height="38" rx="4" fill="#F59E0B" />
          <rect x="28" y="6" width="32" height="38" rx="4" fill="#FBBF24" />
          <rect x="4" y="9" width="24" height="32" rx="2" fill="#FFFBEB" />
          <rect x="32" y="9" width="24" height="32" rx="2" fill="#FEF3C7" />
        </g>
      </g>
    </svg>
  )
}

export function TargetBullseyeIllustration() {
  return (
    <svg viewBox="0 0 110 110" className="h-24 w-24 shrink-0 select-none" aria-hidden="true">
      <ellipse cx="52" cy="96" rx="30" ry="7" fill="#E2E8F0" />
      <circle cx="50" cy="54" r="36" fill="#F43F5E" />
      <circle cx="50" cy="54" r="27" fill="#FFFFFF" />
      <circle cx="50" cy="54" r="18" fill="#FB7185" />
      <circle cx="50" cy="54" r="9" fill="#FFFFFF" />
      <circle cx="50" cy="54" r="4" fill="#F43F5E" />
      {/* Arrow */}
      <path d="M51 53L89 22" stroke="#1E3A8A" strokeWidth="4" strokeLinecap="round" />
      <polygon points="86,16 99,13 94,26" fill="#3B82F6" />
      <polygon points="50,54 58,52 54,46" fill="#1E3A8A" />
    </svg>
  )
}
