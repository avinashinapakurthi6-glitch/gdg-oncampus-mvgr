import { GDG_SOCIAL_LINKS, type SocialLinkItem } from '../data/starterChapterData';

function SocialBrandIcon({ id }: { id: SocialLinkItem['id'] }) {
  switch (id) {
    case 'linkedin':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
  }
}

interface GdgSocialLinksProps {
  variant?: 'card' | 'footer';
}

export function GdgSocialLinks({ variant = 'card' }: GdgSocialLinksProps) {
  if (variant === 'footer') {
    return (
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="GDG social media links">
        {GDG_SOCIAL_LINKS.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#1A73E8] transition-colors whitespace-nowrap shrink-0"
          >
            <SocialBrandIcon id={item.id} />
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="pt-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
        Connect with GDG
      </p>
      <div className="flex flex-wrap items-center gap-2" aria-label="GDG social media links">
        {GDG_SOCIAL_LINKS.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-[#1A73E8] hover:text-[#1A73E8] transition-colors whitespace-nowrap shrink-0"
          >
            <SocialBrandIcon id={item.id} />
            <span>{item.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
