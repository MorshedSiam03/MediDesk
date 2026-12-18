import { useId } from 'react';

/** MediDesk mark: medical cross in a rounded square, with the name */
export function LogoMark({ className = 'size-9' }) {
  // Each mark its own gradient id: with a shared one, a mark points at a hidden one (the desktop sidebar on a phone) and shows nothing
  const id = `md-g-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#0b7a99" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id})`} />
      <path d="M27 14h10v13h13v10H37v13H27V37H14V27h13z" fill="#fff" />
    </svg>
  );
}

export default function Logo({ light = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className={`font-display text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-base-content'}`}>
        Medi<span className={light ? 'text-cyan-300' : 'text-primary'}>Desk</span>
      </span>
    </span>
  );
}
