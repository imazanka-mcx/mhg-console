import { redirect } from 'next/navigation';

import { permissionsAt } from '../../auth/access.ts';
import { currentActor } from '../../auth/actor.ts';
import { peopleAuthority } from '../../people/delegate.ts';
import { signOutAction } from '../login/actions.ts';
import { ConsoleNav, type NavItem } from './console-nav.tsx';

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

  // Absent rather than disabled: a nav that lists what you cannot reach is
  // just a map of other people's authority. Unbuilt sections (needs: null)
  // stay out until they exist.
  const items: NavItem[] = SECTIONS.filter((s) => {
    if (s.needs === null) return false;
    const needs: readonly string[] = typeof s.needs === 'string' ? [s.needs] : s.needs;
    return needs.some((n) => held.has(n));
  }).map((s) => ({ href: s.href, label: s.label }));

  // From lg the shell is exactly one screen tall: the nav rail and the working
  // area each scroll on their own, and the page itself never scrolls (same
  // shell as Inspire). Below lg the page scrolls under the sticky top bar.
  // Print drops the fixed height so pages aren't clipped.
  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:flex-row lg:overflow-hidden print:block print:h-auto print:overflow-visible">
      <ConsoleNav items={items} userName={actor.name} userEmail={actor.email} signOut={signOutAction} />
      <main className="min-h-0 min-w-0 flex-1 scroll-pt-4 overflow-x-auto bg-slate-50 p-4 sm:scroll-pt-6 sm:p-6 lg:scroll-pt-8 lg:overflow-y-auto lg:p-8 print:overflow-visible">{children}</main>
    </div>
  );
}
