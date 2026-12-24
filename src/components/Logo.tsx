interface LogoProps {
  size?: number;
  /** Anima caderneta surgindo + check se desenhando (usado na splash). */
  animado?: boolean;
  className?: string;
}

/** Logo do Feito a Dois: caderneta de capa em degradê rosa→âmbar, argolas
 *  no topo e página creme com lista e check. Fonte: public/logo.svg. */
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
        <linearGradient id="feito-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ec4899" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="#0f172a" />
      <g className={animado ? 'logo-caderneta' : undefined}>
        {/* capa */}
        <rect x="116" y="100" width="280" height="332" rx="36" fill="url(#feito-grad)" />
        {/* página */}
        <rect x="144" y="144" width="224" height="260" rx="20" fill="#fffbeb" />
        {/* linhas da lista */}
        <path d="M184 204h144" stroke="#94a3b8" strokeWidth="16" strokeLinecap="round" opacity="0.45" />
        <path d="M184 244h104" stroke="#94a3b8" strokeWidth="16" strokeLinecap="round" opacity="0.45" />
        {/* check */}
        <path
          className={animado ? 'logo-check' : undefined}
          d="M196 318l44 44 84-96"
          fill="none"
          stroke="#db2777"
          strokeWidth="36"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* argolas no topo */}
        <g fill="none" stroke="#e2e8f0" strokeWidth="15">
          <circle cx="176" cy="100" r="20" />
          <circle cx="240" cy="100" r="20" />
          <circle cx="304" cy="100" r="20" />
          <circle cx="368" cy="100" r="20" />
        </g>
      </g>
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
