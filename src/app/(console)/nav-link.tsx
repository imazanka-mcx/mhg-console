'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** A sidebar row with Inspire's active state: a Key Gold marker and a lifted surface. */
export function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`relative block rounded px-3 py-2 text-sm transition-colors hover:bg-nav-hover hover:text-nav-ink ${
        active
          ? 'bg-white/10 font-medium text-nav-ink before:absolute before:-left-2 before:inset-y-1.5 before:w-[3px] before:rounded-r before:bg-nav-marker'
          : 'text-nav-dim'
      }`}
    >
      {label}
    </Link>
  );
}
