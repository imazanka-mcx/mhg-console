import { prisma } from '../db.ts';
import { readSession } from './session.ts';
import { can, hasConsoleAccess, PORTFOLIO, type Actor, type Target } from './access.ts';
import { peopleAuthority, type PeopleAuthority } from '../people/delegate.ts';

/**
 * The half of access that needs a request (docs/01 §2.6).
 *
 * Split from access.ts because `next/headers` exists only inside the Next
 * bundler: a CLI importing anything that transitively reaches it fails to load
 * at all. Keeping the database-facing rules free of the request context is what
 * lets `npm run sunrise` and the app share one implementation of a grant.
 */

/** The signed-in person, or null. Suspended and offboarded people are not signed in. */
export async function currentActor(): Promise<Actor | null> {
  const session = await readSession();
  if (!session) return null;
  const person = await prisma.person.findUnique({ where: { id: session.personId } });
  if (!person || person.status !== 'active') return null;
  // Checked per request, not only at sign-in: a corporate seat that is closed
  // leaves the console on the next click, not when the cookie expires.
  if (!(await hasConsoleAccess(person.id))) return null;
  return { id: person.id, email: person.email, name: person.name, status: person.status };
}

/** Throws unless the signed-in person holds `permission`. Use at the top of any action. */
export async function requirePermission(
  permission: string,
  target: Target = PORTFOLIO,
): Promise<Actor> {
  const actor = await currentActor();
  if (!actor) throw new Error('Not signed in.');
  if (!(await can(actor.id, permission, target))) {
    throw new Error(`Not permitted: ${permission}`);
  }
  return actor;
}

/**
 * The signed-in person and what they may do on People: everything for
 * corporate (people.manage), their own hotels for a GM or regional GM
 * (staff.manage, docs/01 §2.10). null when they may change nobody.
 */
export async function requirePeopleAuthority(): Promise<{ actor: Actor; auth: PeopleAuthority } | null> {
  const actor = await currentActor();
  if (!actor) return null;
  const auth = await peopleAuthority(actor.id);
  return auth ? { actor, auth } : null;
}
