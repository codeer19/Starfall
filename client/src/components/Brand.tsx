export function StarMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <radialGradient id="sm-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".3" stopColor="#FFDFA0" stopOpacity=".9" />
          <stop offset="1" stopColor="#FFDFA0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sm-trail" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#B9D6FF" stopOpacity="0" />
          <stop offset="1" stopColor="#B9D6FF" stopOpacity=".9" />
        </linearGradient>
      </defs>
      <path d="M3 29L17.5 14.5" stroke="url(#sm-trail)" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="20" cy="12" r="10" fill="url(#sm-glow)" />
      <path d="M20 4.5l1.3 6.2 6.2 1.3-6.2 1.3L20 19.5l-1.3-6.2-6.2-1.3 6.2-1.3z" fill="#fff" />
    </svg>
  );
}

export function Brand() {
  return (
    <div className="sky-text flex items-center gap-2.5 select-none">
      <StarMark />
      <span className="text-[12.5px] font-semibold tracking-[0.42em] text-ink/90">STARFALL</span>
    </div>
  );
}
