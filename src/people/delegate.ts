import type { Prisma } from '@prisma/client';

import { prisma } from '../db.ts';
import { permissionsAt } from '../auth/access.ts';
import { roleByKey } from '../auth/catalog.ts';
import {
  NO_ACCESS,
  expandInspiredrevAccess,
  inspiredrevAccessOf,
  type Consumer,
} from '../auth/consumer-roles.ts';
import {
  STAFF_MANAGE,
  buildReach,
  holdsCorporateRole,
  inspiredrevBeyond,
  reachesAnything,
  refuseGrant,
  type ActorGrant,
  type GrantShape,
  type Reach,
} from '../auth/delegation.ts';
import { isLive, type Scope } from '../auth/scope.ts';
import { resolveProperty } from '../groups/groups.ts';

/**
 * Who may manage people, and where (docs/01 §2.10). The database half of
 * src/auth/delegation.ts: it resolves the actor's grants to the hotels and
 * groups they reach, then asks the pure rules.
 *
 * Corporate (people.manage, portfolio) passes every check here unchanged.
 * A scoped manager — a GM, a regional GM — passes only inside their reach.
 *
 * No `next/*` here; the People actions and pages call these.
 */

export class DelegationRefusal extends Error {}

/** One of the actor's grants as far as InspiredREV is concerned: where it lands and what it gives there. */
interface RevHolding {
  all: boolean;
  propertyIds: ReadonlySet<string>;
  groupId: string | null;
  ticks: readonly string[];
}

export type PeopleAuthority =
  | { kind: 'corporate'; actorId: string }
  | {
      kind: 'scoped';
      actorId: string;
      reach: Reach;
      /** Every inn code, current and past, of each hotel in reach → its property id. */
      codes: ReadonlyMap<string, string>;
      rev: readonly RevHolding[];
    };

/** Every inn code a property has flown, by property id. Property grants hold codes; a rebrand changes it. */
async function codesByProperty(propertyIds: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!propertyIds.length) return out;
  const rows = await prisma.innCode.findMany({
    where: { propertyId: { in: [...propertyIds] } },
    select: { code: true, propertyId: true },
  });
  for (const r of rows) out.set(r.propertyId, [...(out.get(r.propertyId) ?? []), r.code]);
  return out;
}

async function propertyIdForCode(code: string): Promise<string | null> {
  const row = await prisma.innCode.findUnique({ where: { code }, select: { propertyId: true } });
  if (row) return row.propertyId;
  return (await resolveProperty(code))?.id ?? null;
}

/** InspiredREV ticks a grant gives, from its stored row, or its role's default when it has no rows. */
function revTicksOf(grant: {
  roleKey: string;
  downstream: { consumer: string; consumerRole: string; access: string[] }[];
}): string[] {
  if (grant.downstream.length) {
    const row = grant.downstream.find((d) => d.consumer === 'inspiredrev');
    if (!row) return [];
    return row.access.length ? expandInspiredrevAccess(row.access) : inspiredrevAccessOf(row.consumerRole);
  }
  return inspiredrevAccessOf(roleByKey(grant.roleKey)?.links.inspiredrev?.role);
}

/**
 * What this person may do on People: everything (corporate), something within
 * a reach (a GM or regional GM), or nothing (null).
 */
export async function peopleAuthority(actorId: string): Promise<PeopleAuthority | null> {
  const held = await permissionsAt(actorId);
  if (held.has('people.manage')) return { kind: 'corporate', actorId };

  const now = new Date();
  const grants = (
    await prisma.grant.findMany({
      where: { personId: actorId, effectiveTo: null },
      include: { role: { include: { permissions: true } }, downstream: true },
    })
  ).filter((g) => isLive(g, now));
  if (!grants.some((g) => g.role.permissions.some((p) => p.permissionKey === STAFF_MANAGE))) return null;

  // Resolve each grant to the hotels it reaches today.
  const groupIds = grants.filter((g) => g.scope === 'group' && g.scopeRef).map((g) => g.scopeRef!);
  const members = groupIds.length
    ? await prisma.propertyGroupMember.findMany({ where: { groupId: { in: groupIds } }, select: { groupId: true, propertyId: true } })
    : [];
  const resolved: (ActorGrant & { all: boolean; ticks: string[] })[] = [];
  for (const g of grants) {
    let propertyIds: string[] = [];
    if (g.scope === 'property' && g.scopeRef) {
      const id = await propertyIdForCode(g.scopeRef);
      if (id) propertyIds = [id];
    } else if (g.scope === 'group' && g.scopeRef) {
      propertyIds = members.filter((m) => m.groupId === g.scopeRef).map((m) => m.propertyId);
    }
    resolved.push({
      roleKey: g.roleKey,
      permissions: g.role.permissions.map((p) => p.permissionKey),
      propertyIds,
      groupId: g.scope === 'group' ? g.scopeRef : null,
      all: g.scope === 'portfolio',
      ticks: revTicksOf(g),
    });
  }

  const reach = buildReach(resolved);
  if (!reachesAnything(reach)) return null;
  const codes = new Map<string, string>();
  for (const [propertyId, list] of await codesByProperty([...reach.properties.keys()])) {
    for (const code of list) codes.set(code, propertyId);
  }
  return {
    kind: 'scoped',
    actorId,
    reach,
    codes,
    rev: resolved.map((r) => ({
      all: r.all,
      propertyIds: new Set(r.propertyIds),
      groupId: r.groupId ?? null,
      ticks: r.ticks,
    })),
  };
}

/** Where a grant lands, resolved for the rules. */
async function shapeOf(roleKey: string, scope: Scope, scopeRef: string | null): Promise<GrantShape> {
  if (scope === 'property' && scopeRef) {
    return { roleKey, scope, propertyId: await propertyIdForCode(scopeRef.trim().toUpperCase()) };
  }
  if (scope === 'group') return { roleKey, scope, groupId: scopeRef };
  return { roleKey, scope };
}

function revHeldAt(auth: Extract<PeopleAuthority, { kind: 'scoped' }>, shape: GrantShape): Set<string> {
  const out = new Set<string>();
  for (const h of auth.rev) {
    const covers =
      h.all ||
      (shape.scope === 'property' && !!shape.propertyId && h.propertyIds.has(shape.propertyId)) ||
      (shape.scope === 'group' && !!shape.groupId && h.groupId === shape.groupId);
    if (covers) for (const t of h.ticks) out.add(t);
  }
  return out;
}

export interface ProposedGrant {
  roleKey: string;
  scope: Scope;
  scopeRef: string | null;
  downstream?: Partial<Record<Consumer, string>>;
  downstreamAccess?: Partial<Record<Consumer, string[]>>;
}

/** Throws a DelegationRefusal unless this actor may open this grant. Corporate always may. */
export async function assertMayGrant(auth: PeopleAuthority, grant: ProposedGrant): Promise<void> {
  if (auth.kind === 'corporate') return;
  const shape = await shapeOf(grant.roleKey, grant.scope, grant.scopeRef);
  const refusal = refuseGrant(auth.reach, shape);
  if (refusal) throw new DelegationRefusal(refusal);

  // InspiredREV: only what the actor can do there themselves.
  const chosen = grant.downstream?.inspiredrev;
  if (chosen === NO_ACCESS) return;
  const role = chosen || roleByKey(grant.roleKey)?.links.inspiredrev?.role;
  const list = grant.downstreamAccess?.inspiredrev ?? [];
  const wanted = list.length ? expandInspiredrevAccess(list) : inspiredrevAccessOf(role);
  const beyond = inspiredrevBeyond(wanted, [...revHeldAt(auth, shape)]);
  if (beyond.length) {
    throw new DelegationRefusal(
      `You can only give InspiredREV access you hold there yourself. Not yours to give: ${beyond.join(', ')}.`,
    );
  }
}

/** Throws unless this actor may change or close this existing grant. */
export async function assertMayTouchGrant(auth: PeopleAuthority, grantId: string): Promise<void> {
  if (auth.kind === 'corporate') return;
  const grant = await prisma.grant.findUnique({ where: { id: grantId } });
  if (!grant) throw new DelegationRefusal('No such grant.');
  if (grant.personId === auth.actorId) throw new DelegationRefusal('You can’t change your own access.');
  await assertMayAddTo(auth, grant.personId);
  const refusal = refuseGrant(auth.reach, await shapeOf(grant.roleKey, grant.scope as Scope, grant.scopeRef));
  if (refusal) throw new DelegationRefusal(refusal);
}

/**
 * Why this actor may not edit this person's profile, status or password, or
 * null if they may. A scoped manager may only act on someone whose every live
 * grant they could have handed out — so a GM cannot suspend a person who also
 * works at a hotel they don't run — and never on corporate staff or themselves.
 * Someone with no live access is theirs if everything they ever held was.
 */
export async function refusePerson(auth: PeopleAuthority, personId: string): Promise<string | null> {
  if (auth.kind === 'corporate') return null;
  if (personId === auth.actorId) return 'You can’t change your own account here. Use Account.';
  const grants = await prisma.grant.findMany({
    where: { personId },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  const now = new Date();
  const live = grants.filter((g) => isLive(g, now));
  if (
    holdsCorporateRole(
      live.map((g) => ({ permissions: g.role.permissions.map((rp) => ({ key: rp.permission.key, ownedBy: rp.permission.ownedBy })) })),
    )
  ) {
    return 'That is an MHG corporate account. MHG corporate changes it.';
  }
  const judged = live.length ? live : grants;
  if (!judged.length) return 'They hold no access at the hotels you look after.';
  for (const g of judged) {
    const refusal = refuseGrant(auth.reach, await shapeOf(g.roleKey, g.scope as Scope, g.scopeRef));
    if (refusal) return 'They also hold access you don’t look after, so MHG corporate changes their account.';
  }
  return null;
}

export async function assertMayManagePerson(auth: PeopleAuthority, personId: string): Promise<void> {
  const refusal = await refusePerson(auth, personId);
  if (refusal) throw new DelegationRefusal(refusal);
}

/**
 * Before a scoped manager adds a grant to an existing email: corporate staff
 * are not theirs to touch, even to add a hotel role. Anyone else may be given
 * a grant at their hotel — that is how a transfer in arrives.
 */
export async function assertMayAddTo(auth: PeopleAuthority, personId: string): Promise<void> {
  if (auth.kind === 'corporate') return;
  if (personId === auth.actorId) throw new DelegationRefusal('You can’t grant yourself access.');
  const live = await prisma.grant.findMany({
    where: { personId, effectiveTo: null },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  if (
    holdsCorporateRole(
      live.map((g) => ({ permissions: g.role.permissions.map((rp) => ({ key: rp.permission.key, ownedBy: rp.permission.ownedBy })) })),
    )
  ) {
    throw new DelegationRefusal('That email belongs to an MHG corporate account. MHG corporate changes it.');
  }
}

/** The grant refs a scoped manager sees: inn codes of hotels in reach, and the groups they hold. */
export function visibleRefs(auth: Extract<PeopleAuthority, { kind: 'scoped' }>): string[] {
  return [...auth.codes.keys(), ...auth.reach.groups.keys()];
}

/** People a scoped manager may see: anyone who holds, or held, access in their reach. */
export function visiblePeopleWhere(auth: Extract<PeopleAuthority, { kind: 'scoped' }>): Prisma.PersonWhereInput {
  return { grants: { some: { scopeRef: { in: visibleRefs(auth) } } } };
}

/** Is this grant one a scoped manager sees? Grants elsewhere stay out of view. */
export function grantVisible(
  auth: PeopleAuthority,
  grant: { scope: string; scopeRef: string | null },
): boolean {
  if (auth.kind === 'corporate') return true;
  if (!grant.scopeRef) return false;
  return grant.scope === 'group' ? auth.reach.groups.has(grant.scopeRef) : auth.codes.has(grant.scopeRef);
}

/**
 * May this actor change or close this grant? The page's answer, for showing
 * the buttons; the actions ask assertMayTouchGrant again, against the database.
 */
export function mayTouch(
  auth: PeopleAuthority,
  grant: { roleKey: string; scope: string; scopeRef: string | null; personId: string },
): boolean {
  if (auth.kind === 'corporate') return true;
  if (grant.personId === auth.actorId) return false;
  const scope = grant.scope as Scope;
  return (
    refuseGrant(auth.reach, {
      roleKey: grant.roleKey,
      scope,
      propertyId: scope === 'property' && grant.scopeRef ? (auth.codes.get(grant.scopeRef) ?? null) : null,
      groupId: scope === 'group' ? grant.scopeRef : null,
    }) === null
  );
}

/** The most senior field role this actor reaches anywhere; corporate is unbounded. */
export function topLevel(auth: PeopleAuthority): number {
  if (auth.kind === 'corporate') return Infinity;
  return Math.max(-1, ...auth.reach.properties.values(), ...auth.reach.groups.values());
}
