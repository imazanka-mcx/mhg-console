'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavItem = { href: string; label: string };

/**
 * The Console's side rail, built to the same measurements as Inspire's and
 * InspiredREV's AppNav: a 240px rail from lg up (p-4 header, p-3 item list with
 * space-y-1, px-3 py-2 text-sm rows, p-4 footer), and below lg a sticky top bar
 * with a menu button that opens the rail as a drawer. Colors stay the
 * Console's own nav-* tokens.
 */
export function ConsoleNav({
  items,
  userName,
  userEmail,
  signOut,
}: {
  items: NavItem[];
  userName: string;
  userEmail: string;
  signOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const navContent = (
    <>
      <div className="shrink-0 border-b border-nav-rule p-4">
        {/* 30px tall, the height Inspire gives its horizontal lockup. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mhg/mhg-monogram-reversed.svg" alt="MHG" className="h-[30px] w-auto" />
        <div className="mt-2 text-xs text-nav-dim">Corporate Console</div>
      </div>

      <nav className="nav-scroll min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={isActive(item.href) ? 'page' : undefined}
            className={`relative block rounded px-3 py-2 text-sm transition-colors hover:bg-nav-hover hover:text-nav-ink ${
              isActive(item.href)
                ? 'bg-white/10 font-medium text-nav-ink before:absolute before:-left-3 before:inset-y-1.5 before:w-[3px] before:rounded-r before:bg-nav-marker'
                : 'text-nav-dim'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="shrink-0 border-t border-nav-rule p-4 text-sm">
        <div className="truncate font-medium text-nav-ink">{userName}</div>
        <div className="truncate text-xs text-nav-dim">{userEmail}</div>
        <div className="mt-2 flex gap-3">
          <Link
            href="/account"
            onClick={() => setOpen(false)}
            className="text-xs text-nav-dim underline hover:text-nav-ink"
          >
            Account
          </Link>
          <form action={signOut}>
            <button type="submit" className="text-xs text-nav-dim underline hover:text-nav-ink">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Phone and tablet top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-nav-rule bg-nav px-4 py-3 text-nav-ink lg:hidden print:hidden">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="rounded p-1 hover:bg-white/10"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mhg/mhg-monogram-reversed.svg" alt="MHG" className="h-7 w-auto" />
        <span className="ml-auto text-xs text-nav-dim">Corporate Console</span>
      </header>

      {/* Static rail on desktop */}
      <aside className="hidden min-h-0 w-60 shrink-0 flex-col bg-nav text-nav-ink lg:flex print:hidden">{navContent}</aside>

      {/* Drawer below lg */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-64 max-w-[80%] flex-col bg-nav text-nav-ink shadow-xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-2 rounded p-1 text-nav-dim hover:bg-white/10 hover:text-nav-ink"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="6" y1="18" x2="18" y2="6" />
              </svg>
            </button>
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
