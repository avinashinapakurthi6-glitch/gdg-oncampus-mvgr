import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { GdgWordmarkLogo, MvgrLogo } from './BrandLogos';

interface NavbarProps {
  user: User | null;
  isAdmin: boolean;
  onLogin: () => void;
  onOpenAccount: () => void;
  onOpenOrganizerConsole: () => void;
}

const NAV_LINKS = [
  { label: 'Events', href: '#events' },
  { label: 'Updates', href: '#updates' },
  { label: 'Tracks', href: '#tracks' },
  { label: 'Organizers', href: '#organizers' },
  { label: 'About', href: '#about' },
];

export function Navbar({
  user,
  isAdmin,
  onLogin,
  onOpenAccount,
  onOpenOrganizerConsole,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryActionLabel = user
    ? isAdmin
      ? 'Admin Panel'
      : 'Member Panel'
    : 'Login';

  const handlePrimaryAction = () => {
    if (!user) {
      onLogin();
    } else if (isAdmin) {
      onOpenOrganizerConsole();
    } else {
      onOpenAccount();
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single clean brand lockup */}
        <a
          href="#top"
          aria-label="Google Developer Groups on Campus MVGR home"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A73E8]"
        >
          <GdgWordmarkLogo className="h-6 sm:h-7 w-auto" />
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <MvgrLogo className="w-8 h-8" />
        </a>

        {/* Zone 2: Single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-slate-900 hover:underline underline-offset-4 decoration-slate-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A73E8]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1A73E8] cursor-pointer"
          >
            {primaryActionLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 text-slate-700 hover:text-slate-900 rounded-lg border border-slate-200 bg-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <nav className="flex flex-col space-y-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-2.5 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handlePrimaryAction();
              }}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1A73E8] rounded-lg hover:bg-[#1557B0] transition-colors"
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
