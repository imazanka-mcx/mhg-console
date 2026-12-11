'use client';

import { useState } from 'react';

import {
  CONSUMER_ROLES,
  INSPIREDREV_ACCESSES,
  inspiredrevAccessOf,
  inspiredrevRoleFor,
} from '../../../auth/consumer-roles.ts';
import { ACCESS_FIELD, ACCESS_MARKER } from '../../../people/grant-form.ts';

/**
 * Role, scope, target and per-app access — the part of a grant every People
 * form asks for (docs/01 §2.5, §2.7). Shared by Grant access and Change grant
 * so both offer exactly the same choices, and grantAccess refuses the same
 * things. Inspire follows the role; InspiredREV is a checkbox list open to
 * every role, starting from the role's default.
 */

export interface RoleOption {
  key: string;
  name: string;
  description: string;
  assignableAt: readonly string[];
  /** What the role becomes in each app (docs/01 §2.7). */
  links: Partial<Record<'inspire' | 'inspiredrev', { role: string; also?: string[] }>>;
}

export interface GroupOption {
  id: string;
  name: string;
  kind: string;
  members: number;
}

export const APPS = [
  { key: 'inspire', label: 'Inspire' },
  { key: 'inspiredrev', label: 'InspiredREV' },
] as const;

export const pretty = (k: string) => k.replace(/_/g, ' ');

export const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
export const LABEL = 'mb-1 block text-xs font-medium text-slate-600';

export interface GrantInitial {
  roleKey?: string;
  scope?: string;
  scopeRef?: string;
  downstream?: Partial<Record<'inspire' | 'inspiredrev', string>>;
}

export function GrantFields({
  roles,
  groups,
  initial = {},
  idPrefix = '',
}: {
  roles: RoleOption[];
  groups: GroupOption[];
  initial?: GrantInitial;
  /** Keeps element ids unique when several forms share a page. */
  idPrefix?: string;
}) {
  const [roleKey, setRoleKey] = useState(initial.roleKey ?? roles[0]?.key ?? '');
  const role = roles.find((r) => r.key === roleKey);
  const scopes = role?.assignableAt ?? ['portfolio'];
  const [scope, setScope] = useState<string>(initial.scope ?? scopes[0] ?? 'portfolio');
  const effectiveScope = scopes.includes(scope) ? scope : (scopes[0] ?? 'portfolio');
  const sameAsInitial = roleKey === initial.roleKey;

  // InspiredREV ticks. An existing grant starts from what it became; a grant
  // older than grant_downstream (no rows) and a new one start from the role's
  // default. Changing the role starts again from the new role's default.
  const startingTicks = (key: string): string[] => {
    const initialRows = initial.downstream ?? {};
    if (key === initial.roleKey && Object.keys(initialRows).length) {
      return inspiredrevAccessOf(initialRows.inspiredrev);
    }
    return inspiredrevAccessOf(roles.find((r) => r.key === key)?.links.inspiredrev?.role);
  };
  const [ticks, setTicks] = useState<string[]>(() => startingTicks(roleKey));
  const pickRole = (key: string) => {
    setRoleKey(key);
    setTicks(startingTicks(key));
  };

  return (
    <>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor={`${idPrefix}roleKey`}>
            Role
          </label>
          <select
            id={`${idPrefix}roleKey`}
            name="roleKey"
            value={roleKey}
            onChange={(e) => pickRole(e.target.value)}
            className={INPUT}
          >
            {roles.map((r) => (
              <option key={r.key} value={r.key}>
                {r.name}
              </option>
            ))}
          </select>
          {role ? <p className="mt-1 text-xs text-slate-500">{role.description}</p> : null}
        </div>
        <div>
          <label className={LABEL} htmlFor={`${idPrefix}scope`}>
            Scope
          </label>
          <select
            id={`${idPrefix}scope`}
            name="scope"
            value={effectiveScope}
            onChange={(e) => setScope(e.target.value)}
            className={INPUT}
          >
            {scopes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            {scopes.length === 1
              ? `This role is only assignable at ${scopes[0]}.`
              : 'Narrower is safer — a grant covers everything under its scope.'}
          </p>
        </div>
      </div>

      {role ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {APPS.filter((app) => app.key === 'inspire').map((app) => {
            const link = role.links[app.key];
            const options = link ? [link.role, ...(link.also ?? [])] : [];
            return (
              <div key={`${role.key}-${app.key}`}>
                <label className={LABEL} htmlFor={`${idPrefix}downstream_${app.key}`}>
                  In {app.label}
                </label>
                {options.length > 1 ? (
                  <select
                    id={`${idPrefix}downstream_${app.key}`}
                    name={`downstream_${app.key}`}
                    defaultValue={(sameAsInitial && initial.downstream?.[app.key]) || options[0]}
                    className={INPUT}
                  >
                    {options.map((o, i) => (
                      <option key={o} value={o}>
                        {pretty(o)}
                        {i === 0 ? ' (default)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                    {options[0] ? pretty(options[0]) : 'No access'}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : null}

      {role ? (
        <InspiredRevAccess
          idPrefix={idPrefix}
          ticks={ticks}
          setTicks={setTicks}
          scope={effectiveScope}
          preferred={role.links.inspiredrev?.role}
        />
      ) : null}

      {effectiveScope === 'property' ? (
        <div className="mt-4">
          <label className={LABEL} htmlFor={`${idPrefix}scopeRef`}>
            Inn code
          </label>
          <input
            id={`${idPrefix}scopeRef`}
            name="scopeRef"
            maxLength={64}
            placeholder="EVVBC"
            defaultValue={effectiveScope === initial.scope ? (initial.scopeRef ?? '') : ''}
            className={`${INPUT} font-mono`}
          />
          <p className="mt-1 text-xs text-slate-500">
            Checked against the registry — a grant pointing at nothing looks like access and confers
            none.
          </p>
        </div>
      ) : null}

      {effectiveScope === 'group' ? (
        <div className="mt-4">
          <label className={LABEL} htmlFor={`${idPrefix}scopeRef`}>
            Group
          </label>
          {groups.length === 0 ? (
            <p className="rounded border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
              There are no groups yet, so there is nothing to grant at group scope. Draw one under
              Groups first — a region is a set of properties, not a tier.
            </p>
          ) : (
            <>
              <select
                id={`${idPrefix}scopeRef`}
                name="scopeRef"
                className={INPUT}
                defaultValue={(effectiveScope === initial.scope && initial.scopeRef) || groups[0]?.id}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} — {g.kind}, {g.members} propert{g.members === 1 ? 'y' : 'ies'}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Covers whatever is in the group today, and whatever is in it tomorrow. Redrawing the
                group does not touch this grant — that is the point.
              </p>
            </>
          )}
        </div>
      ) : null}

    </>
  );
}

/**
 * InspiredREV access as checkboxes, open to every role (docs/01 §2.7).
 * InspiredREV holds one role per person, so the ticks become the narrowest
 * role that covers them. Anything that role brings along is shown ticked and
 * locked, so the form never claims less than the person will get. The server
 * resolves the same ticks again; nothing computed here is trusted.
 */
function InspiredRevAccess({
  idPrefix,
  ticks,
  setTicks,
  scope,
  preferred,
}: {
  idPrefix: string;
  ticks: string[];
  setTicks: (t: string[]) => void;
  scope: string;
  preferred?: string | undefined;
}) {
  const allowed = (key: string) =>
    scope === 'portfolio' || !INSPIREDREV_ACCESSES.find((a) => a.key === key)?.portfolioOnly;
  // A portfolio-only tick left over from a wider scope is dropped, not posted.
  const picked = ticks.filter(allowed);
  const becomes = inspiredrevRoleFor(picked, { preferred });
  const covered = inspiredrevAccessOf(becomes);
  const extra = covered.filter((k) => !picked.includes(k));
  const roleName = (key: string) => CONSUMER_ROLES.find((r) => r.consumer === 'inspiredrev' && r.key === key)?.name ?? pretty(key);

  const toggle = (key: string, on: boolean) =>
    setTicks(on ? [...picked, key] : picked.filter((k) => k !== key));

  return (
    <fieldset className="mt-4">
      <legend className={LABEL}>In InspiredREV</legend>
      <input type="hidden" name={ACCESS_MARKER} value="1" />
      <div className="space-y-2 rounded border border-slate-200 p-3">
        {INSPIREDREV_ACCESSES.map((a) => {
          const isPicked = picked.includes(a.key);
          const included = !isPicked && covered.includes(a.key);
          const disabled = included || !allowed(a.key);
          const id = `${idPrefix}${ACCESS_FIELD}_${a.key}`;
          return (
            <div key={a.key} className="flex items-start gap-2">
              <input
                id={id}
                type="checkbox"
                name={ACCESS_FIELD}
                value={a.key}
                checked={isPicked || included}
                disabled={disabled}
                onChange={(e) => toggle(a.key, e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:opacity-60"
              />
              <label htmlFor={id} className={`text-sm ${disabled && !included ? 'text-slate-400' : 'text-slate-700'}`}>
                {a.name}
                {included ? <span className="text-slate-500"> (comes with {roleName(becomes!)})</span> : null}
                <span className="block text-xs text-slate-500">
                  {!allowed(a.key) ? 'Only on a portfolio grant: InspiredREV admins see every hotel.' : a.description}
                </span>
              </label>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {becomes
          ? `They will be ${roleName(becomes)} in InspiredREV, covering this grant’s scope.`
          : 'No InspiredREV access on this grant.'}
        {extra.length && picked.length
          ? ' InspiredREV gives one role per person, so the greyed items come with it.'
          : ''}
      </p>
    </fieldset>
  );
}
