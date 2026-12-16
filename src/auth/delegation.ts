import type { Scope } from './scope.ts';

/**
 * Scoped people management (docs/01 §2.10): a GM looks after the people at
 * their own hotel, and a regional GM the people across their group, from the
 * console, without seeing the rest of the registry.
 *
 * It rides the same grants as everything else. `staff.manage` is a console
 * permission like any other, held at the scope of the grant that carries it,
 * so a GM's reach is exactly their GM grant and a regional GM's is their
 * group — redraw the group and their reach moves with it, no grant touched.
 * Corporate's `people.manage` (portfolio) is untouched by any of this.
 *
 * Within that reach, three limits, all refusals:
 *   - only field roles (FIELD_LEVEL) — never a corporate seat, a property
 *     admin or an ownership principal; corporate hands those out;
 *   - only at or below the actor's own level where the grant lands;
 *   - in InspiredREV, only access the actor holds there themselves.
 *
 * Pure, like scope.ts: no Prisma, so every rule is a unit test.
 */

/** The permission a scoped manager holds. Capped at group: portfolio-wide is people.manage. */
export const STAFF_MANAGE = 'staff.manage';

/**
 * Console permissions that put someone in the console WITHOUT making them
 * corporate staff. A GM who can add their own front desk is still a hotel
 * employee: Inspire's property admin may still re-role them, and they list
 * under On property, not MHG corporate.
 */
export const FIELD_CONSOLE_PERMISSIONS: readonly string[] = [STAFF_MANAGE];

/**
 * The roles a scoped manager may hand out, and how senior each is. The ranks
 * follow Inspire's (consumer-roles.ts), so "at or below your level" means the
 * same in the console as it does in Inspire's Users & Roles. Absent roles —
 * owner, registrar, viewer, property admin, property owner, and the
 * portfolio-capable revenue manager and sales seats — are corporate's to give.
 */
export const FIELD_LEVEL: Readonly<Record<string, number>> = {
  property_readonly: 10,
  housekeeping: 40,
  front_desk: 60,
  auditor: 60,
  property_revenue_manager: 70,
  director_of_sales: 80,
  gm: 80,
  regional_gm: 90,
};

export function fieldLevel(roleKey: string): number | null {
  return FIELD_LEVEL[roleKey] ?? null;
}

/**
 * One of the actor's live grants, resolved: the hotels it reaches today (a
 * property grant's one hotel, a group grant's members) and, for a group
 * grant, the group itself.
 */
export interface ActorGrant {
  roleKey: string;
  /** Permission keys the grant's role carries. */
  permissions: readonly string[];
  /** Registry property ids this grant reaches. */
  propertyIds: readonly string[];
  /** Set for a group grant. */
  groupId?: string | null;
}

/**
 * Where a scoped manager has a say, and at what level: the most senior field
 * role among their staff.manage grants that reach each hotel or group. A
 * hotel or group that is absent is outside their reach.
 */
export interface Reach {
  properties: ReadonlyMap<string, number>;
  groups: ReadonlyMap<string, number>;
}

const TOP = Math.max(...Object.values(FIELD_LEVEL));

export function buildReach(grants: readonly ActorGrant[]): Reach {
  const properties = new Map<string, number>();
  const groups = new Map<string, number>();
  const raise = (m: Map<string, number>, k: string, level: number) => {
    if ((m.get(k) ?? -1) < level) m.set(k, level);
  };
  for (const g of grants) {
    if (!g.permissions.includes(STAFF_MANAGE)) continue;
    // A grant that carries staff.manage without being a field role (none
    // today) still reaches, at the top of the field ladder.
    const level = fieldLevel(g.roleKey) ?? TOP;
    for (const id of g.propertyIds) raise(properties, id, level);
    if (g.groupId) raise(groups, g.groupId, level);
  }
  return { properties, groups };
}

/** True when the actor has a say anywhere at all. */
export function reachesAnything(reach: Reach): boolean {
  return reach.properties.size > 0 || reach.groups.size > 0;
}

/**
 * A grant someone wants to open, or one that exists and someone wants to
 * change or close: its role, and where it lands. `propertyId` for a property
 * grant (resolved from its inn code), `groupId` for a group grant.
 */
export interface GrantShape {
  roleKey: string;
  scope: Scope;
  propertyId?: string | null;
  groupId?: string | null;
}

/**
 * Why the actor may not open (or change, or close) this grant, or null if
 * they may. The same answer covers an existing grant: you may only touch what
 * you could have handed out.
 */
export function refuseGrant(reach: Reach, grant: GrantShape): string | null {
  const level = fieldLevel(grant.roleKey);
  if (level === null) return `Only MHG corporate can grant or change the ${grant.roleKey.replace(/_/g, ' ')} role.`;
  if (grant.scope === 'portfolio') return 'Only MHG corporate can grant access across the portfolio.';

  const mine =
    grant.scope === 'group'
      ? (grant.groupId ? reach.groups.get(grant.groupId) : undefined)
      : (grant.propertyId ? reach.properties.get(grant.propertyId) : undefined);
  if (mine === undefined) {
    return grant.scope === 'group'
      ? 'You can only grant group access on a group you look after yourself.'
      : 'That hotel is outside the properties you look after.';
  }
  if (level > mine) return 'That role is above your own, so MHG corporate grants it.';
  return null;
}

/**
 * InspiredREV: a scoped manager can only hand out what they can do there
 * themselves. `wanted` and `held` are both InspiredREV tick lists, expanded
 * (expandInspiredrevAccess); the result is what is missing.
 */
export function inspiredrevBeyond(wanted: readonly string[], held: readonly string[]): string[] {
  const have = new Set(held);
  return wanted.filter((k) => !have.has(k));
}

/**
 * Is this person corporate staff, as opposed to someone at a hotel who may
 * also use the console for their own people? Corporate holds a console
 * permission other than the field ones.
 */
export function holdsCorporateRole(grants: readonly { permissions: readonly { key: string; ownedBy: string }[] }[]): boolean {
  return grants.some((g) =>
    g.permissions.some((p) => p.ownedBy === 'console' && !FIELD_CONSOLE_PERMISSIONS.includes(p.key)),
  );
}
