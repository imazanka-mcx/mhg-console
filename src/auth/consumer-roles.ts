import type { Scope } from './scope.ts';

/**
 * The role crosswalk (docs/01 §2.7) — how a console role becomes a role inside
 * Inspire and inside InspiredREV, so one person, one grant, reaches all three.
 *
 * Two halves:
 *   - CONSUMER_ROLES mirrors the roles each consumer enforces in its own code
 *     (Inspire's Role and OrgRole enums, InspiredREV's Role enum). It is a copy
 *     of their code, not a design: when a consumer adds or changes a role, this
 *     list follows in the same change.
 *   - Each console role in catalog.ts names, per consumer, the one role it
 *     becomes there (`RoleSeed.links`). No link means no access in that app.
 *
 * `carries` is what makes the crosswalk safe. It lists the console permission
 * keys a consumer role implies downstream — Inspire's `gm` posts to folios and
 * manages A/R, so it carries `folio.post`, `ar.view` and `ar.manage`. A console
 * role may only link to a consumer role whose `carries` it also holds itself,
 * which puts the link under the direct-bill firewall (§2.3): a role carrying
 * `ar.manage` is property-only, so nothing can link a portfolio grant to an
 * Inspire role with A/R authority by accident.
 *
 * Deliberately free of Prisma imports, like scope.ts: the rule should be
 * testable without a database.
 */

export const CONSUMERS = ['inspire', 'inspiredrev'] as const;
export type Consumer = (typeof CONSUMERS)[number];

/**
 * `org` — held once, applies across the consumer's whole organization
 * (Inspire's corporate_admin / corporate_viewer).
 * `property` — held per property (Inspire's property roles). InspiredREV has a
 * single role per user with its grants deciding where, so every InspiredREV
 * role is `property` tier: the console grant's scope becomes its AccessGrant.
 */
export type ConsumerTier = 'org' | 'property';

export interface ConsumerRoleSeed {
  consumer: Consumer;
  key: string;
  name: string;
  tier: ConsumerTier;
  /** The consumer's own ordering — higher is more privilege. Lateral roles are low. */
  rank: number;
  /** Console permission keys this role implies inside the consumer. */
  carries: string[];
}

export const CONSUMER_ROLES: ConsumerRoleSeed[] = [
  // ── Inspire — mhotels-inspire/src/lib/rbac.ts ───────────────────────────
  // carries follows what Inspire actually checks: canManageAr is gm+, the
  // ar module admits admin/gm/sales/auditor, folio posting is front_desk+ — and
  // revenue_manager (rank 70) clears front_desk (60), so it posts too. sales
  // ranks with gm and auditor with front_desk, so each carries what its peer does.
  { consumer: 'inspire', key: 'corporate_admin', name: 'Corporate admin', tier: 'org', rank: 100, carries: ['ar.view', 'ar.manage', 'folio.post'] },
  { consumer: 'inspire', key: 'corporate_viewer', name: 'Corporate viewer', tier: 'org', rank: 10, carries: [] },
  { consumer: 'inspire', key: 'admin', name: 'Property admin', tier: 'property', rank: 100, carries: ['ar.view', 'ar.manage', 'folio.post'] },
  { consumer: 'inspire', key: 'gm', name: 'General manager', tier: 'property', rank: 80, carries: ['ar.view', 'ar.manage', 'folio.post'] },
  { consumer: 'inspire', key: 'sales', name: 'Sales', tier: 'property', rank: 80, carries: ['ar.view', 'ar.manage', 'folio.post'] },
  { consumer: 'inspire', key: 'revenue_manager', name: 'Revenue manager', tier: 'property', rank: 70, carries: ['folio.post'] },
  { consumer: 'inspire', key: 'front_desk', name: 'Front desk', tier: 'property', rank: 60, carries: ['folio.post'] },
  { consumer: 'inspire', key: 'auditor', name: 'Auditor', tier: 'property', rank: 60, carries: ['ar.view', 'folio.post'] },
  { consumer: 'inspire', key: 'housekeeping', name: 'Housekeeping', tier: 'property', rank: 40, carries: [] },
  { consumer: 'inspire', key: 'readonly', name: 'Read-only', tier: 'property', rank: 10, carries: [] },

  // ── InspiredREV — mhg-inspiredrev/src/lib/rbac.ts ───────────────────────
  // Authoring rates and inventory is not a direct-bill authority, so nothing
  // here is capped: an InspiredREV role can ride a portfolio grant.
  { consumer: 'inspiredrev', key: 'admin', name: 'Admin', tier: 'property', rank: 100, carries: [] },
  { consumer: 'inspiredrev', key: 'revenue_manager', name: 'Revenue manager', tier: 'property', rank: 70, carries: [] },
  { consumer: 'inspiredrev', key: 'sales', name: 'Sales', tier: 'property', rank: 60, carries: [] },
  { consumer: 'inspiredrev', key: 'auditor', name: 'Auditor', tier: 'property', rank: 30, carries: [] },
  { consumer: 'inspiredrev', key: 'readonly', name: 'Read-only', tier: 'property', rank: 10, carries: [] },
];

export function consumerRole(consumer: Consumer, key: string): ConsumerRoleSeed | undefined {
  return CONSUMER_ROLES.find((r) => r.consumer === consumer && r.key === key);
}

/**
 * One console role's link into one consumer: the role it becomes by default,
 * and any others a grant may pick instead. A GM is `readonly` in InspiredREV
 * unless the person granting it chooses `revenue_manager` — one console role,
 * not two, with the choice recorded on the grant (§2.7).
 */
export interface LinkSeed {
  /** The consumer role key a grant gets when nothing else is chosen. */
  role: string;
  /** Other consumer role keys a grant of this role may choose instead. */
  also?: string[];
  /**
   * Non-empty only for a link that knowingly breaks the carries rule, with the
   * reason. Listed by validateLinks on every seed so it cannot be forgotten,
   * and refused once the link no longer needs it.
   */
  exception?: string;
}

/** Every consumer role a link allows, the default first. */
export function allowedRoles(link: LinkSeed): string[] {
  return [link.role, ...(link.also ?? []).filter((k) => k !== link.role)];
}

export type Links = Partial<Record<Consumer, LinkSeed>>;

/** The slice of a console role the crosswalk rules need. */
export interface LinkableRole {
  key: string;
  assignableAt: Scope[];
  permissions: string[];
  links: Links;
}

export interface LinkFinding {
  level: 'error' | 'exception';
  role: string;
  consumer: Consumer;
  message: string;
}

/**
 * Check every link against the rules. `error` findings mean the catalog must
 * not be seeded; `exception` findings are the declared, reasoned breaks.
 *
 *   1. A link names a role that exists in that consumer.
 *   2. An `org`-tier consumer role (held org-wide) is only reachable from a
 *      console role assignable at portfolio and nowhere narrower — a
 *      property grant must never become corporate authority.
 *   3. The console role holds everything the consumer role carries, so the
 *      firewall that governs the console role governs the link too.
 *   4. A declared exception must still be needed.
 */
export function validateLinks(
  roles: LinkableRole[],
  consumerRoles: ConsumerRoleSeed[] = CONSUMER_ROLES,
): LinkFinding[] {
  const findings: LinkFinding[] = [];

  for (const role of roles) {
    for (const consumer of CONSUMERS) {
      const link = role.links[consumer];
      if (!link) continue;
      if (new Set(link.also ?? []).size !== (link.also ?? []).length || (link.also ?? []).includes(link.role)) {
        findings.push({ level: 'error', role: role.key, consumer, message: `${role.key} → ${consumer} lists a role twice` });
      }

      const exception = link.exception?.trim() ?? '';
      let exceptionUsed = false;

      for (const key of allowedRoles(link)) {
        const target = consumerRoles.find((r) => r.consumer === consumer && r.key === key);
        if (!target) {
          findings.push({ level: 'error', role: role.key, consumer, message: `${consumer} has no role "${key}"` });
          continue;
        }

        if (target.tier === 'org' && !(role.assignableAt.length === 1 && role.assignableAt[0] === 'portfolio')) {
          findings.push({
            level: 'error',
            role: role.key,
            consumer,
            message: `${consumer} ${target.key} is held org-wide, but ${role.key} is assignable at ${role.assignableAt.join(', ')} — only a portfolio-only role may link to it`,
          });
        }

        const missing = target.carries.filter((k) => !role.permissions.includes(k));
        if (missing.length && !exception) {
          findings.push({
            level: 'error',
            role: role.key,
            consumer,
            message: `${consumer} ${target.key} carries ${missing.join(', ')}, which ${role.key} does not hold`,
          });
        } else if (missing.length) {
          exceptionUsed = true;
          findings.push({
            level: 'exception',
            role: role.key,
            consumer,
            message: `${consumer} ${target.key} carries ${missing.join(', ')} beyond ${role.key} — ${exception}`,
          });
        }
      }

      if (exception && !exceptionUsed) {
        findings.push({
          level: 'error',
          role: role.key,
          consumer,
          message: `the exception on ${role.key} → ${consumer} is no longer needed; remove it`,
        });
      }
    }
  }

  return findings;
}

export class DownstreamChoiceError extends Error {}

/**
 * The choice an InspiredREV grant records when it was given no access there.
 * Never written as a row: a grant whose downstream rows leave a consumer out
 * has no access in it (translate.ts reads rows when there are any).
 */
export const NO_ACCESS = 'none';

/**
 * Consumers whose access is picked per grant rather than fixed by the console
 * role. Any console role may be given any role here, because nothing in it
 * carries a console permission or is held org-wide (both checked by the
 * crosswalk tests), so no choice can get around the firewall. The role's link
 * is only the default the form starts from. A strong front desk agent covering
 * a weekend can be given rate authoring without becoming a revenue manager.
 */
export const OPEN_CONSUMERS: readonly Consumer[] = ['inspiredrev'];

/**
 * InspiredREV access, module by module (docs/01 §2.7). Each InspiredREV grant
 * carries its own list, so one person can edit rates at one hotel and only
 * view yield across a group. The keys are InspiredREV's own permissions —
 * a copy of PERMISSIONS, IMPLIES and ROLE_PERMISSIONS in
 * mhg-inspiredrev/src/lib/rbac.ts. When those change, this follows in the
 * same change.
 */
export interface ModuleSeed {
  key: string;
  name: string;
  description: string;
}

export const INSPIREDREV_MODULES: ModuleSeed[] = [
  { key: 'rates', name: 'Rates', description: 'Rate plans, rate programs and waivers.' },
  { key: 'inventory', name: 'Inventory', description: 'Rooms to sell, by room type and night.' },
  { key: 'restrictions', name: 'Restrictions', description: 'Stay limits, closed to arrival and the like.' },
  { key: 'yield', name: 'Yield', description: 'Pricing rules and recommendations.' },
  { key: 'channels', name: 'Channels', description: 'What goes to the booking channels.' },
  { key: 'partners', name: 'Partner companies', description: 'The registry of companies with negotiated rates.' },
];

export const INSPIREDREV_PERMISSIONS = [
  'rates.view',
  'rates.edit',
  'rates.partner',
  'inventory.view',
  'inventory.edit',
  'restrictions.view',
  'restrictions.edit',
  'yield.view',
  'yield.edit',
  'channels.view',
  'channels.edit',
  'partners.view',
  'partners.edit',
] as const;

/**
 * Not a permission in InspiredREV but its `admin` role, which ignores grants
 * and sees every hotel. Ticking it makes the grant admin there, so it is only
 * given on a portfolio grant.
 */
export const ADMINISTER = 'administer';

/** Every tick the grant form can post, in display order. */
export const INSPIREDREV_TICKS: readonly string[] = [...INSPIREDREV_PERMISSIONS, ADMINISTER];

/** What holding a permission also gives in InspiredREV. Applied once. */
const INSPIREDREV_IMPLIES: Record<string, string[]> = {
  'rates.edit': ['rates.view', 'rates.partner', 'partners.view'],
  'rates.partner': ['rates.view', 'partners.view'],
  'inventory.edit': ['inventory.view'],
  'restrictions.edit': ['restrictions.view'],
  'yield.edit': ['yield.view'],
  'channels.edit': ['channels.view'],
  'partners.edit': ['partners.view'],
};

const ALL_VIEWS = INSPIREDREV_MODULES.map((m) => `${m.key}.view`);

/**
 * What each InspiredREV role gives a grant that carries no list of its own,
 * in tick terms. A copy of InspiredREV's ROLE_PERMISSIONS, plus `administer`
 * for admin.
 */
export const INSPIREDREV_ROLE_ACCESS: Record<string, string[]> = {
  admin: [...INSPIREDREV_PERMISSIONS, ADMINISTER],
  revenue_manager: [...INSPIREDREV_PERMISSIONS],
  sales: ['rates.view', 'rates.partner', 'partners.view'],
  auditor: [...ALL_VIEWS],
  readonly: [...ALL_VIEWS],
};

/** The ticks an InspiredREV role stands for. Empty for no access or an unknown role. */
export function inspiredrevAccessOf(role: string | null | undefined): string[] {
  return role ? sortTicks(INSPIREDREV_ROLE_ACCESS[role] ?? []) : [];
}

function sortTicks(ticks: Iterable<string>): string[] {
  const set = new Set(ticks);
  return INSPIREDREV_TICKS.filter((k) => set.has(k));
}

/**
 * Ticks made whole, the way InspiredREV reads them: each edit brings its view,
 * `rates.edit` brings partner rates and the partner list. Sorted, no repeats.
 * A tick InspiredREV does not have is refused.
 */
export function expandInspiredrevAccess(ticks: readonly string[]): string[] {
  const out = new Set<string>();
  for (const raw of ticks) {
    const key = raw.trim();
    if (!key) continue;
    if (!INSPIREDREV_TICKS.includes(key)) {
      throw new DownstreamChoiceError(`InspiredREV has no access called "${key}".`);
    }
    out.add(key);
    for (const implied of INSPIREDREV_IMPLIES[key] ?? []) out.add(implied);
  }
  return sortTicks(out);
}

/** True for a tick that changes something, rather than only showing it. */
const authors = (key: string) => !key.endsWith('.view');

/**
 * The InspiredREV role a set of ticks is sent with. InspiredREV checks the
 * ticks themselves; the role is what it shows, what an InspiredREV that
 * predates per-module access still goes by, and `admin` when Administer is
 * ticked. So it is the covering role that adds the least authority beyond the
 * ticks — a rates viewer is read-only, not sales — then the least of anything,
 * then the console role's own default (an Auditor stays an auditor). null
 * means no access.
 */
export function inspiredrevRoleFor(
  ticks: readonly string[],
  opts: { preferred?: string | undefined; scope?: Scope | undefined } = {},
): string | null {
  const wanted = expandInspiredrevAccess(ticks);
  if (!wanted.length) return null;

  if (wanted.includes(ADMINISTER) && opts.scope && opts.scope !== 'portfolio') {
    throw new DownstreamChoiceError(
      `Administer InspiredREV is only given on a portfolio grant, not at ${opts.scope}: InspiredREV admins see every hotel.`,
    );
  }

  const candidates = CONSUMER_ROLES.filter(
    (r) => r.consumer === 'inspiredrev' && wanted.every((a) => inspiredrevAccessOf(r.key).includes(a)),
  );
  if (!candidates.length) return null;
  const extra = (key: string) => inspiredrevAccessOf(key).filter((a) => !wanted.includes(a));
  const cost = (key: string): [number, number] => [extra(key).filter(authors).length, extra(key).length];
  const best = candidates.reduce<[number, number]>((min, r) => {
    const c = cost(r.key);
    return c[0] < min[0] || (c[0] === min[0] && c[1] < min[1]) ? c : min;
  }, [Infinity, Infinity]);
  const tied = candidates
    .filter((r) => cost(r.key)[0] === best[0] && cost(r.key)[1] === best[1])
    .sort((a, b) => a.rank - b.rank);
  return (tied.find((r) => r.key === opts.preferred) ?? tied[0]!).key;
}

/**
 * What a grant form's InspiredREV ticks become: the role it is sent with and
 * the list InspiredREV enforces. An admin carries no list, because admin
 * ignores grants there; Administer itself is never in a list.
 */
export function inspiredrevChoice(
  ticks: readonly string[],
  opts: { preferred?: string | undefined; scope?: Scope | undefined } = {},
): { role: string | null; access: string[] } {
  const role = inspiredrevRoleFor(ticks, opts);
  if (!role || role === 'admin') return { role, access: [] };
  return { role, access: expandInspiredrevAccess(ticks).filter((k) => k !== ADMINISTER) };
}

/**
 * The access list a grant stores for one consumer, checked. Only an open
 * consumer (InspiredREV) takes a list, and only alongside a role there; an
 * admin keeps none. Empty means "what the role gives".
 */
export function downstreamAccessFor(
  consumer: Consumer,
  role: string | undefined,
  list: readonly string[] | undefined,
): string[] {
  if (!list?.length) return [];
  if (!OPEN_CONSUMERS.includes(consumer)) {
    throw new DownstreamChoiceError(`${consumer} takes a role, not a list of accesses.`);
  }
  if (!role || role === 'admin') return [];
  const access = expandInspiredrevAccess(list);
  if (access.includes(ADMINISTER)) {
    throw new DownstreamChoiceError('Administer InspiredREV comes with its admin role, not with a list.');
  }
  return access;
}

/** One line for the People page: "edit rates, inventory · view yield · partner rates". */
export function describeInspiredrevAccess(access: readonly string[]): string {
  const has = new Set(expandInspiredrevAccess(access));
  const edit = INSPIREDREV_MODULES.filter((m) => has.has(`${m.key}.edit`)).map((m) => m.name.toLowerCase());
  const view = INSPIREDREV_MODULES.filter((m) => has.has(`${m.key}.view`) && !has.has(`${m.key}.edit`)).map((m) =>
    m.name.toLowerCase(),
  );
  const parts: string[] = [];
  if (edit.length) parts.push(`edit ${edit.join(', ')}`);
  if (view.length) parts.push(`view ${view.join(', ')}`);
  if (has.has('rates.partner') && !has.has('rates.edit')) parts.push('partner rates');
  return parts.join(' · ');
}

/** True for a consumer role that ignores grants and so may only ride a portfolio grant. */
function portfolioOnlyRole(consumer: Consumer, key: string): boolean {
  if (consumer !== 'inspiredrev') return false;
  return (INSPIREDREV_ROLE_ACCESS[key] ?? []).includes(ADMINISTER);
}

/**
 * What a grant of this role becomes in each consumer, given the choices made
 * when it was issued. A consumer with no choice gets the link's default.
 *
 * In Inspire the choice must be one the link allows; a choice for an app the
 * role does not reach is refused, so the grant form is not a way around the
 * crosswalk. In an open consumer (InspiredREV) any of its roles may be chosen,
 * or NO_ACCESS, whatever the console role — except a role that ignores grants,
 * which needs a portfolio grant. `scope` is the grant's; without it that last
 * check is skipped, which only the defaults path (no choices) relies on.
 */
export function resolveDownstream(
  role: { key: string; links: Links },
  choices: Partial<Record<Consumer, string>> = {},
  scope?: Scope,
): Partial<Record<Consumer, string>> {
  const out: Partial<Record<Consumer, string>> = {};
  for (const consumer of CONSUMERS) {
    const link = role.links[consumer];
    const chosen = choices[consumer]?.trim();

    if (OPEN_CONSUMERS.includes(consumer)) {
      if (chosen === NO_ACCESS) continue;
      const pick = chosen || link?.role;
      if (!pick) continue;
      if (!consumerRole(consumer, pick)) {
        throw new DownstreamChoiceError(`${consumer} has no role "${pick}".`);
      }
      if (chosen && scope && scope !== 'portfolio' && portfolioOnlyRole(consumer, pick)) {
        throw new DownstreamChoiceError(
          `${pick} in ${consumer} sees every hotel, so it is only given on a portfolio grant, not at ${scope}.`,
        );
      }
      out[consumer] = pick;
      continue;
    }

    if (!link) {
      if (chosen) {
        throw new DownstreamChoiceError(`${role.key} has no access in ${consumer}, so there is nothing to choose there.`);
      }
      continue;
    }
    const allowed = allowedRoles(link);
    if (chosen && !allowed.includes(chosen)) {
      throw new DownstreamChoiceError(
        `${role.key} can be ${allowed.join(' or ')} in ${consumer}, not ${chosen}.`,
      );
    }
    out[consumer] = chosen || link.role;
  }
  return out;
}

/**
 * The other direction (§2.9): a role as a consumer names it → the console role
 * that stands for it. Used when Inspire's Users flow provisions someone, and by
 * the one-time import of local accounts. One answer per consumer role, and
 * only the scopes it may arrive at — Inspire's property roles are only ever
 * granted at one hotel there, so they map to property-only console roles that
 * carry no console access. Anything missing here is not accepted from a
 * consumer: corporate seats are provisioned in the console, never from below.
 */
export const FROM_CONSUMER: Record<Consumer, Record<string, { roleKey: string; scopes: Scope[] }>> = {
  inspire: {
    admin: { roleKey: 'property_admin', scopes: ['property'] },
    gm: { roleKey: 'gm', scopes: ['property'] },
    sales: { roleKey: 'director_of_sales', scopes: ['property'] },
    revenue_manager: { roleKey: 'property_revenue_manager', scopes: ['property'] },
    front_desk: { roleKey: 'front_desk', scopes: ['property'] },
    housekeeping: { roleKey: 'housekeeping', scopes: ['property'] },
    auditor: { roleKey: 'auditor', scopes: ['property'] },
    readonly: { roleKey: 'property_readonly', scopes: ['property'] },
  },
  inspiredrev: {
    revenue_manager: { roleKey: 'revenue_manager', scopes: ['portfolio', 'property'] },
    sales: { roleKey: 'sales', scopes: ['portfolio', 'property'] },
    readonly: { roleKey: 'property_readonly', scopes: ['property'] },
  },
};

/** The console role for a consumer's role at a scope, or null if it is not accepted from below. */
export function consoleRoleFor(consumer: Consumer, role: string, scope: Scope): string | null {
  const m = FROM_CONSUMER[consumer][role];
  return m && m.scopes.includes(scope) ? m.roleKey : null;
}
