import Link from 'next/link';
import type { Prisma } from '@prisma/client';

import { prisma } from '../../../db.ts';
import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { ROLES } from '../../../auth/catalog.ts';
import { listGroups } from '../../../groups/groups.ts';
import { PeopleFilters } from './people-filters.tsx';
import { ProvisionForms } from './provision-forms.tsx';
import { RevokeButton } from './revoke-button.tsx';

export const dynamic = 'force-dynamic';

/** Rows per page. Hotel staff will run to thousands, so the list never loads whole. */
const PAGE_SIZE = 50;

const STATUSES = ['invited', 'active', 'suspended', 'offboarded'] as const;

const STATUS_STYLE: Record<string, string> = {
  invited: 'bg-warning-50 text-warning-700 ring-warning-200',
  active: 'bg-success-50 text-success-700 ring-success-200',
  suspended: 'bg-danger-50 text-danger-700 ring-danger-200',
  offboarded: 'bg-slate-100 text-slate-600 ring-slate-200',
};

/** Widest scope first, so the row shows the grant that reaches furthest. */
const SCOPE_RANK: Record<string, number> = { portfolio: 0, group: 1, property: 2 };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const day = (d: Date) => d.toISOString().slice(0, 10);

export default async function PeoplePage({ searchParams }: { searchParams: Search }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  const canManage = held.has('people.manage');

  const view = one(searchParams.view) === 'property' ? 'property' : 'corporate';
  const q = one(searchParams.q).trim();
  const status = (STATUSES as readonly string[]).includes(one(searchParams.status))
    ? one(searchParams.status)
    : '';
  const at = one(searchParams.at);
  const page = Math.max(1, Number.parseInt(one(searchParams.page), 10) || 1);

  // Two kinds of people, one registry (docs/01 §2.9). Corporate staff hold a
  // live role that reaches the console; everyone else works at a hotel and
  // signs in to Inspire and InspiredREV only — whether corporate onboarded
  // them here or a GM added them in Inspire.
  const now = new Date();
  const corporate: Prisma.PersonWhereInput = {
    grants: {
      some: {
        effectiveTo: null,
        effectiveFrom: { lte: now },
        role: { permissions: { some: { permission: { ownedBy: 'console' } } } },
      },
    },
  };
  const filters: Prisma.PersonWhereInput[] = [];
  if (q) {
    filters.push({
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ],
    });
  }
  if (status) filters.push({ status: status as (typeof STATUSES)[number] });
  if (at) filters.push({ grants: { some: { effectiveTo: null, scopeRef: at } } });
  const corporateWhere: Prisma.PersonWhereInput = { AND: [corporate, ...filters] };
  const propertyWhere: Prisma.PersonWhereInput = { AND: [{ NOT: corporate }, ...filters] };
  const where = view === 'corporate' ? corporateWhere : propertyWhere;

  const [groups, properties, places, corporateCount, propertyCount, people] = await Promise.all([
    listGroups(),
    prisma.property.findMany({ select: { code: true, name: true } }),
    prisma.grant.findMany({
      where: { effectiveTo: null, scopeRef: { not: null } },
      distinct: ['scope', 'scopeRef'],
      select: { scope: true, scopeRef: true },
    }),
    prisma.person.count({ where: corporateWhere }),
    prisma.person.count({ where: propertyWhere }),
    prisma.person.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        grants: {
          orderBy: { effectiveFrom: 'desc' },
          include: { role: { select: { name: true } }, grantedBy: { select: { name: true } } },
        },
      },
    }),
  ]);

  const groupOptions = groups.map((g) => ({
    id: g.id,
    name: g.name,
    kind: g.kind as string,
    members: g._count.members,
  }));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const propertyName = new Map(properties.map((p) => [p.code, p.name]));
  const where_ = (scope: string, ref: string | null) =>
    !ref
      ? 'Portfolio'
      : scope === 'group'
        ? (groupName.get(ref) ?? ref)
        : propertyName.has(ref)
          ? `${ref} · ${propertyName.get(ref)}`
          : ref;
  const placeOptions = places
    .filter((p): p is { scope: typeof p.scope; scopeRef: string } => p.scopeRef !== null)
    .map((p) => ({ value: p.scopeRef, label: where_(p.scope, p.scopeRef), scope: p.scope as string }))
    .sort((a, b) => a.scope.localeCompare(b.scope) || a.label.localeCompare(b.label));

  const total = view === 'corporate' ? corporateCount : propertyCount;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (patch: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const merged = { view, q, status, at, page: String(page), ...patch };
    for (const [k, v] of Object.entries(merged)) {
      if (v === null || v === '' || (k === 'page' && String(v) === '1')) continue;
      if (k === 'view' && v === 'corporate') continue;
      p.set(k, String(v));
    }
    const s = p.toString();
    return s ? `/people?${s}` : '/people';
  };

  const tabs = [
    { key: 'corporate', label: 'MHG corporate', count: corporateCount },
    { key: 'property', label: 'On property', count: propertyCount },
  ] as const;
  const blurb =
    view === 'corporate'
      ? 'Use the MHG Console, and reach Inspire and InspiredREV through their corporate roles.'
      : 'Hotel staff, onboarded here or added by a GM in Inspire. They never use the console; corporate can change or suspend them here.';
  const filtered = Boolean(q || status || at);

  return (
    <div className="max-w-5xl">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">People</h1>
          <p className="mt-1 text-sm text-slate-600">
            One account per person, for good. Moving to another property or coming back later adds a
            grant, not a new account.
          </p>
        </div>
        {canManage ? <ProvisionForms roles={ROLES} groups={groupOptions} /> : null}
      </div>

      <nav className="mt-8 flex gap-6 border-b border-slate-200" aria-label="Who">
        {tabs.map((t) => {
          const current = t.key === view;
          return (
            <Link
              key={t.key}
              href={href({ view: t.key, page: null })}
              aria-current={current ? 'page' : undefined}
              className={`-mb-px border-b-2 pb-2 text-sm ${
                current
                  ? 'border-brand-600 font-medium text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
              <span className="ml-1.5 text-xs tabular-nums text-slate-500">{t.count.toLocaleString()}</span>
            </Link>
          );
        })}
      </nav>
      <p className="mt-3 text-xs text-slate-500">{blurb}</p>

      <PeopleFilters
        key={`${view}|${q}|${status}|${at}`}
        view={view}
        q={q}
        status={status}
        at={at}
        statuses={STATUSES}
        places={placeOptions}
      />

      <div className="mt-3 overflow-hidden rounded-lg bg-white shadow-sm">
        <div
          className="hidden grid-cols-[1rem_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_5.5rem] gap-4 border-b border-slate-100 px-4 py-2 text-xs font-medium text-slate-500 sm:grid"
          aria-hidden
        >
          <span />
          <span>Name</span>
          <span>Email</span>
          <span>Access</span>
          <span className="text-right">Status</span>
        </div>

        <ul className="divide-y divide-slate-100">
          {people.map((p) => {
            const live = p.grants
              .filter((g) => g.effectiveTo === null)
              .sort(
                (a, b) =>
                  (SCOPE_RANK[a.scope] ?? 9) - (SCOPE_RANK[b.scope] ?? 9) ||
                  b.effectiveFrom.getTime() - a.effectiveFrom.getTime(),
              );
            const closed = p.grants.filter((g) => g.effectiveTo !== null);
            const primary = live[0];
            return (
              <li key={p.id}>
                <details className="group">
                  <summary className="grid cursor-pointer list-none grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none sm:grid-cols-[1rem_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_5.5rem] [&::-webkit-details-marker]:hidden">
                    <svg
                      viewBox="0 0 16 16"
                      className="h-3 w-3 text-slate-400 transition-transform group-open:rotate-90"
                      aria-hidden
                    >
                      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.75" />
                    </svg>
                    <span className="truncate font-medium text-slate-900">{p.name}</span>
                    <span className="hidden truncate text-slate-600 sm:block">{p.email}</span>
                    <span className="col-start-2 row-start-2 truncate text-xs text-slate-600 sm:col-start-auto sm:row-start-auto sm:text-sm">
                      {primary ? (
                        <>
                          <span className="text-slate-800">{primary.role.name}</span>
                          <span className="text-slate-500"> · {where_(primary.scope, primary.scopeRef)}</span>
                          {live.length > 1 ? (
                            <span className="ml-1.5 text-xs text-slate-500">+{live.length - 1}</span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-slate-500">No live access</span>
                      )}
                    </span>
                    <span className="col-start-3 row-span-2 row-start-1 text-right sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          STATUS_STYLE[p.status] ?? ''
                        }`}
                      >
                        {p.status}
                      </span>
                    </span>
                  </summary>

                  <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 pl-12 text-sm">
                    <p className="text-xs text-slate-600 sm:hidden">{p.email}</p>
                    {p.status === 'invited' ? (
                      <p className="text-xs text-warning-700">
                        Invited but has never set a password, so cannot sign in yet.
                      </p>
                    ) : null}

                    <ul className="space-y-2">
                      {live.map((g) => (
                        <li key={g.id}>
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                            <span className="font-medium text-slate-800">{g.role.name}</span>
                            <span className="text-xs text-slate-600">
                              {where_(g.scope, g.scopeRef)} · v{g.roleVersion}
                            </span>
                            <span className="text-xs text-slate-500">
                              since {day(g.effectiveFrom)}
                              {g.grantedBy ? ` · by ${g.grantedBy.name}` : ' · sunrise'}
                            </span>
                            {canManage ? <RevokeButton grantId={g.id} /> : null}
                          </div>
                          {g.reason ? <p className="text-xs text-slate-500">{g.reason}</p> : null}
                        </li>
                      ))}
                      {live.length === 0 ? <li className="text-xs text-slate-500">No live access.</li> : null}
                    </ul>

                    {closed.length > 0 ? (
                      <details className="mt-3">
                        <summary className="cursor-pointer text-xs text-slate-500">
                          {closed.length} closed grant{closed.length === 1 ? '' : 's'}
                        </summary>
                        <ul className="mt-1.5 space-y-1">
                          {closed.map((g) => (
                            <li key={g.id} className="text-xs text-slate-500">
                              {g.role.name} · {where_(g.scope, g.scopeRef)} · {day(g.effectiveFrom)} →{' '}
                              {g.effectiveTo ? day(g.effectiveTo) : ''}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}

                    <Link
                      href={`/people/${p.id}`}
                      className="mt-3 inline-block text-xs font-medium text-brand-600 hover:underline"
                    >
                      {canManage ? 'Open profile to edit, change access or reset password →' : 'Open profile →'}
                    </Link>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>

        {people.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-500">
            {filtered ? 'Nobody matches these filters.' : 'Nobody yet.'}
          </p>
        ) : null}
      </div>

      {total > 0 ? (
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            {((page - 1) * PAGE_SIZE + 1).toLocaleString()}–
            {Math.min(page * PAGE_SIZE, total).toLocaleString()} of {total.toLocaleString()}
          </span>
          {pages > 1 ? (
            <span className="flex gap-4">
              {page > 1 ? (
                <Link href={href({ page: page - 1 })} className="text-brand-600 hover:underline">
                  ← Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={href({ page: page + 1 })} className="text-brand-600 hover:underline">
                  Next →
                </Link>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}

      <p className="mt-6 text-xs text-slate-500">
        Nothing is deleted. Closing a grant sets its end date and leaves the row, so who had access
        on any given day stays answerable.
      </p>
    </div>
  );
}
