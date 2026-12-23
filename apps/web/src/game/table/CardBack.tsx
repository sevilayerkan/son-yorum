import { useId } from 'react';
import { logoMark } from '../../site/BrandMark';

/** Branded back. No card content. In play it shows only the logo; the home hero keeps the SY monogram. */
export function CardBack({ mark = 'logo' }: { mark?: 'logo' | 'monogram' }) {
  const clipId = `card-back-logo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <div className="h-full w-full rounded-xl bg-[#1a1830] shadow-md ring-1 ring-[#B69AFF]/60">
      <svg viewBox="0 0 80 112" className="h-full w-full" aria-hidden="true">
        <rect
          x="5"
          y="5"
          width="70"
          height="102"
          rx="8"
          fill="none"
          stroke="#B69AFF"
          strokeWidth="1.5"
        />
        <rect
          x="10"
          y="10"
          width="60"
          height="92"
          rx="6"
          fill="none"
          stroke="#694B99"
          strokeWidth="1"
        />
        {mark === 'monogram' ? (
          <>
            <text x="40" y="58" textAnchor="middle" fill="#B69AFF" fontSize="16" fontWeight="700">
              SY
            </text>
            <text x="40" y="74" textAnchor="middle" fill="#A9A4BC" fontSize="6" letterSpacing="1">
              SON YORUM
            </text>
          </>
        ) : (
          <>
            <clipPath id={clipId}>
              <rect x="25" y="41" width="30" height="30" rx="6.6" />
            </clipPath>
            <image
              href={logoMark}
              x="25"
              y="41"
              width="30"
              height="30"
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid meet"
            />
          </>
        )}
      </svg>
    </div>
  );
}
