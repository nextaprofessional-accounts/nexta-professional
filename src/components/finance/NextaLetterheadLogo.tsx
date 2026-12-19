interface NextaLetterheadLogoProps {
  size?: 'sm' | 'md' | 'lg';
  accentColor?: string;
  onDark?: boolean;
  companyName?: string;
}

export function NextaLetterheadLogo({
  size = 'md',
  accentColor = '#0F766E',
  onDark = false,
  companyName,
}: NextaLetterheadLogoProps) {
  const dimensions =
    size === 'sm'
      ? { box: 34, mark: 20, title: 'text-[11px]', sub: 'text-[8.5px]' }
      : size === 'lg'
        ? { box: 52, mark: 30, title: 'text-sm', sub: 'text-[10px]' }
        : { box: 42, mark: 24, title: 'text-xs', sub: 'text-[9px]' };

  const primary = onDark ? '#FFFFFF' : accentColor;
  const subColor = onDark ? 'rgba(255,255,255,0.78)' : '#64748B';
  const showLockup =
    !companyName || companyName.toLowerCase().includes('nexta');

  return (
    <div
      data-testid="nexta-letterhead-logo"
      className="inline-flex items-center gap-2.5 shrink-0 select-none"
      aria-label="Nexta Professional Official Emblem"
    >
      <div
        className="rounded-lg flex items-center justify-center shrink-0"
        style={{
          width: dimensions.box,
          height: dimensions.box,
          backgroundColor: onDark ? 'rgba(255,255,255,0.16)' : accentColor,
          border: onDark ? '1px solid rgba(255,255,255,0.28)' : 'none',
        }}
      >
        <svg
          width={dimensions.mark}
          height={dimensions.mark}
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
        >
          {/* Ledger frame */}
          <rect
            x="4"
            y="4"
            width="24"
            height="24"
            rx="5"
            stroke="white"
            strokeWidth="1.7"
            strokeOpacity="0.45"
          />
          {/* Crisp geometric N monogram */}
          <path
            d="M10.5 22V10L21.5 22V10"
            stroke="white"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Ledger tick line */}
          <path
            d="M10.5 25H21.5"
            stroke="white"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeOpacity="0.7"
          />
        </svg>
      </div>

      {showLockup && (
        <div className="leading-none pr-1 border-r border-slate-200/80 hidden sm:block" style={onDark ? { borderColor: 'rgba(255,255,255,0.24)' } : undefined}>
          <span
            className={`block font-display font-bold tracking-[0.14em] uppercase ${dimensions.title}`}
            style={{ color: primary }}
          >
            NEXTA
          </span>
          <span
            className={`block font-medium tracking-[0.18em] uppercase mt-1 ${dimensions.sub}`}
            style={{ color: subColor }}
          >
            PROFESSIONAL
          </span>
        </div>
      )}
    </div>
  );
}
