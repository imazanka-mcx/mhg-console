import Link from 'next/link';
import { redirect } from 'next/navigation';

import { permissionsAt } from '../../auth/access.ts';
import { currentActor } from '../../auth/actor.ts';
import { peopleAuthority } from '../../people/delegate.ts';
import { signOutAction } from '../login/actions.ts';
import { NavLink } from './nav-link.tsx';

/**
 * Everything inside this group requires a session (docs/01 §2.6).
 *
 * The guard is here rather than in middleware on purpose: middleware runs on
 * the edge without a database, so it could only check that a token parses — not
 * whether the person is still active or still holds anything. Resolving grants
 * per request is the difference between revoking access and waiting for a token
 * to expire.
 */

const SECTIONS = [
  { href: '/portfolio', label: 'Portfolio', needs: 'property.read' },
  { href: '/groups', label: 'Groups', needs: 'group.read' },
  { href: '/organizations', label: 'Organizations', needs: 'org.read' },
  { href: '/people', label: 'People', needs: 'people.read' },
  // Decided here, held in Inspire (docs/01 §3.2). The coding standard tab alone
  // is enough reason to show it, so it opens for either permission.
  { href: '/room-types', label: 'Room types', needs: ['roomtypes.manage', 'standards.manage'] },
  // Held in InspiredREV, written and decided here (docs/01 §3.2).
  { href: '/rate-programs', label: 'Rate programs', needs: 'programs.manage' },
  // The CNR master list: held in InspiredREV, mirrored into Inspire (§3.2).
  { href: '/partners', label: 'Partner companies', needs: 'partners.manage' },
  // Held in Inspire, edited here (§3.2, 2026-12-16).
  { href: '/stand-up', label: 'Stand-up', needs: 'property.standup' },
  { href: '/gl-chart', label: 'GL chart', needs: 'gl.manage' },
  { href: '/integrations', label: 'Integrations', needs: 'integrations.manage' },
  { href: '/oversight', label: 'Oversight', needs: null },
  { href: '/standards', label: 'Standards', needs: null },
] as const satisfies readonly { href: string; label: string; needs: string | readonly string[] | null }[];

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const actor = await currentActor();
  if (!actor) redirect('/login');

  const held = await permissionsAt(actor.id);
  // A GM or regional GM holds staff.manage at their hotel or group, not
  // portfolio-wide, so it never shows up in `held`. People is the one page
  // that opens for it (§2.10); everything else stays corporate.
  if (!held.has('people.read') && (await peopleAuthority(actor.id))) held.add('people.read');

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav className="flex w-full shrink-0 flex-col bg-nav text-nav-dim md:w-56">
        <div className="border-b border-nav-rule px-5 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mhg-monogram-reverse.png" alt="MHG" className="h-6 w-auto" />
          <div className="mt-2 text-xs text-nav-dim">Corporate Console</div>
        </div>

        <ul className="flex gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col md:gap-0.5 md:overflow-visible">
          {SECTIONS.map((s) => {
            const built = s.needs !== null;
            const needs: readonly string[] = s.needs === null ? [] : typeof s.needs === 'string' ? [s.needs] : s.needs;
            const allowed = built && needs.some((n) => held.has(n));
            // Unbuilt sections stay out of the nav until they exist.
            if (!built) return null;
            if (!allowed) {
              // Absent rather than disabled: a nav that lists what you cannot
              // reach is just a map of other people's authority.
              return null;
            }
            return (
              <li key={s.href} className="shrink-0">
                <NavLink href={s.href} label={s.label} />
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-3 border-t border-nav-rule px-4 py-3 md:block">
          <Link href="/account" className="block truncate text-xs font-medium text-nav-ink hover:underline">
            {actor.name}
          </Link>
          <div className="hidden truncate text-xs text-nav-dim md:block">{actor.email}</div>
          <form action={signOutAction} className="ml-auto md:ml-0 md:mt-2">
            <button type="submit" className="text-xs text-nav-dim hover:text-nav-ink">
              Sign out
            </button>
          </form>
        </div>
      </nav>

      <main className="min-w-0 flex-1 overflow-x-auto bg-slate-50 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
