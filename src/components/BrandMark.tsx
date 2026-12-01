import React, { useState } from 'react';
import { Shop2BoldDuotoneIcon } from '@solar-icons/react';

export function BrandMark({ size = 28, name = 'RESTAVO' }: { size?: number; name?: string }) {
  const displayName = (name || 'RESTAVO').trim() || 'RESTAVO';
  const monogram = displayName.charAt(0).toUpperCase();

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="restavoMarkGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--restavo-primary)" />
            <stop offset="100%" stopColor="var(--restavo-accent)" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#restavoMarkGrad)" />
        <text
          x="15.5"
          y="22"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Onest, sans-serif"
          fontWeight="800"
          fontSize="17"
        >
          {monogram}
        </text>
        <circle cx="24.5" cy="8.5" r="2.2" fill="#FFFFFF" fillOpacity="0.88" />
      </svg>
      <span
        className="text-lg font-extrabold tracking-tight"
        style={{ color: 'var(--restavo-heading)' }}
      >
        {displayName}
      </span>
    </span>
  );
}

/** Crisp modern staggered 3-line menu icon for mobile & sidebar toggles */
export function MenuBurgerIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M4 7H20" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M4 12H15" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M4 17H18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/** Crisp 4-tile grid icon for bottom-bar "Меню / Ещё" tab */
export function GridMenuIcon({ size = 19 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="6.5" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle = 'RESTAVO',
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 p-8 text-center ${className}`}
        style={{
          backgroundColor: 'var(--restavo-section-bg)',
          color: 'var(--restavo-muted)',
        }}
      >
        <Shop2BoldDuotoneIcon size={40} color="var(--restavo-primary)" />
        <span className="text-sm font-medium">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
