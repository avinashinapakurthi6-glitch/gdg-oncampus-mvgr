import { useState } from 'react';

interface LogoProps {
  className?: string;
}

export const GDG_WORDMARK_LOGO_SRC = '/assets/aistudio/image_321d73d1.png';
export const MVGR_COLLEGE_LOGO_SRC = '/assets/aistudio/image_74e70242.png';

/**
 * Fallback 4-color Google Developer Groups `< >` bracket emblem.
 */
export function GdgMark({ className = 'w-8 h-4' }: LogoProps) {
  return (
    <svg
      viewBox="0 0 96 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Google Developer Groups logo"
    >
      <path d="M36 9L14 24" stroke="#EA4335" strokeWidth="10" strokeLinecap="round" />
      <path d="M14 24L36 39" stroke="#4285F4" strokeWidth="10" strokeLinecap="round" />
      <path d="M60 9L82 24" stroke="#34A853" strokeWidth="10" strokeLinecap="round" />
      <path d="M82 24L60 39" stroke="#FBBC04" strokeWidth="10" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Official Google Developer Groups horizontal logo asset with SVG fallback.
 */
export function GdgWordmarkLogo({ className = 'h-7 w-auto' }: LogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="inline-flex items-center gap-2 font-display text-base font-semibold text-slate-800 whitespace-nowrap shrink-0">
        <GdgMark className="w-7 h-4 shrink-0" />
        <span>Google Developer Groups</span>
      </span>
    );
  }

  return (
    <img
      src={GDG_WORDMARK_LOGO_SRC}
      alt="Google Developer Groups"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-contain shrink-0 ${className}`}
    />
  );
}

/**
 * Official MVGR College of Engineering (MANSAS Fort Vizianagaram) seal with fallback.
 */
export function MvgrLogo({ className = 'w-12 h-12' }: LogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`inline-flex items-center justify-center rounded-full bg-[#8B1522] text-white font-display font-bold text-xs tracking-tight border border-slate-200 shrink-0 ${className}`}
        role="img"
        aria-label="MVGR College of Engineering emblem"
      >
        MVGR
      </div>
    );
  }

  return (
    <img
      src={MVGR_COLLEGE_LOGO_SRC}
      alt="MVGR College of Engineering Vizianagaram seal"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-contain rounded-full bg-white shrink-0 ${className}`}
    />
  );
}
