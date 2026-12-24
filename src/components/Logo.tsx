interface LogoProps {
  size?: number;
  /** Anima coração desenhando + check (usado na splash). */
  animado?: boolean;
  className?: string;
}

/** Logo do Feito a Dois: coração em degradê rosa→âmbar com check branco. */
export function Logo({ size = 40, animado = false, className }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label="Feito a Dois"
    >
      <defs>
        <linearGradient id="feito-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ec4899" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="#0f172a" />
      <path
        className={animado ? 'logo-coracao' : undefined}
        fill="url(#feito-grad)"
        d="M256 428C150 340 72 272 72 188c0-52 40-88 88-88 40 0 76 22 96 56 20-34 56-56 96-56 48 0 88 36 88 88 0 84-78 152-184 240z"
      />
      <path
        className={animado ? 'logo-check' : undefined}
        d="M168 258l62 56 118-112"
        fill="none"
        stroke="#fff"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NomeApp({ className = '' }: { className?: string }) {
  return (
    <span className={`font-bold tracking-tight ${className}`}>
      Feito <span className="bg-gradient-to-r from-pink-500 to-amber-500 bg-clip-text text-transparent">a Dois</span>
    </span>
  );
}
