import Link from 'next/link';
import { notFound } from 'next/navigation';

import { prisma } from '../../../../db.ts';
import { permissionsAt, hasConsoleAccess } from '../../../../auth/access.ts';
import { currentActor } from '../../../../auth/actor.ts';
import { ROLES } from '../../../../auth/catalog.ts';
import { fieldLevel } from '../../../../auth/delegation.ts';
import { grantVisible, mayTouch, peopleAuthority, refusePerson, topLevel } from '../../../../people/delegate.ts';
import { describeInspiredrevAccess } from '../../../../auth/consumer-roles.ts';
import { listGroups } from '../../../../groups/groups.ts';
import { peopleProvisioningFor } from '../../../../people/publish.ts';
import { RevokeButton } from '../revoke-button.tsx';
import { ChangeGrant, ProfileForm, ResetPasswordForm, StatusForm } from './person-forms.tsx';

export const dynamic = 'force-dynamic';

const APP_LABEL: Record<string, string> = { inspire: 'Inspire', inspiredrev: 'InspiredREV' };
const pretty = (k: string) => k.replace(/_/g, ' ');

export default async function PersonPage({ params }: { params: { id: string } }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  // Corporate sees everyone; a GM or regional GM only people with access at
  // the hotels they look after, and only that access (§2.10).
  const auth = actor ? await peopleAuthority(actor.id) : null;
  const scoped = auth?.kind === 'scoped' ? auth : null;
  if (!held.has('people.read') && !scoped) notFound();

  const person = await prisma.person.findUnique({
    where: { id: params.id },
    include: {
      grants: {
        orderBy: { effectiveFrom: 'desc' },
        include: { role: true, grantedBy: { select: { name: true } }, downstream: true },
      },
    },
  });
  if (!person) notFound();
  const shown = auth ? person.grants.filter((g) => grantVisible(auth, g)) : person.grants;
  if (scoped && shown.length === 0) notFound();
  // Profile, status and password: corporate always; a scoped manager only
  // when every live grant the person holds is theirs to give.
  const canManage = auth !== null && (await refusePerson(auth, person.id)) === null;
  const elsewhere =
    person.grants.filter((g) => g.effectiveTo === null).length - shown.filter((g) => g.effectiveTo === null).length;

  const [groups, delivery, usesConsole] = await Promise.all([
    listGroups(),
    peopleProvisioningFor(person.id),
    hasConsoleAccess(person.id),
  ]);
  const groupOptions = groups
    .filter((g) => !scoped || scoped.reach.groups.has(g.id))
    .map((g) => ({ id: g.id, name: g.name, kind: g.kind as string, members: g._count.members }));
  const propertyOptions = scoped
    ? await prisma.property.findMany({
        where: { id: { in: [...scoped.reach.properties.keys()] } },
        select: { code: true, name: true },
        orderBy: { code: 'asc' },
      })
    : undefined;
  const roleOptions = scoped
    ? ROLES.filter((r) => {
        const level = fieldLevel(r.key);
        return level !== null && level <= topLevel(scoped);
      })
    : ROLES;
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const live = shown.filter((g) => g.effectiveTo === null);
  const closed = shown.filter((g) => g.effectiveTo !== null);

  return (
    <div className="max-w-4xl">
      <Link href="/people" className="text-sm text-brand-600 hover:underline">← People</Link>
      <div className="mt-2 flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">{person.name}</h1>
        <span className="text-sm text-slate-600">{person.status}</span>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {person.email} · {usesConsole ? 'uses the MHG Console' : 'Inspire and InspiredREV only — no console access'}
      </p>

      <section className="mt-6 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Access</h2>
        <ul className="mt-3 divide-y divide-slate-100">
          {live.map((g) => {
            const down = Object.fromEntries(g.downstream.map((d) => [d.consumer, d.consumerRole])) as Record<string, string>;
            const revAccess = g.downstream.find((d) => d.consumer === 'inspiredrev')?.access ?? [];
            const touch = auth !== null && mayTouch(auth, g);
            return (
              <li key={g.id} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium text-slate-800">{g.role.name}</span>
                  <span className="text-xs text-slate-600">
                    {g.scope}
                    {g.scopeRef ? ` · ${g.scope === 'group' ? (groupName.get(g.scopeRef) ?? g.scopeRef) : g.scopeRef}` : ''}
                  </span>
                  {Object.keys(down).length ? (
                    <span className="text-xs text-slate-600">
                      {Object.entries(down)
                        .map(([app, role]) =>
                          app === 'inspiredrev' && revAccess.length
                            ? `${APP_LABEL[app] ?? app}: ${describeInspiredrevAccess(revAccess)}`
                            : `${APP_LABEL[app] ?? app}: ${pretty(role)}`,
                        )
                        .join(' · ')}
                    </span>
                  ) : null}
                  <span className="text-xs text-slate-500">
                    since {g.effectiveFrom.toISOString().slice(0, 10)}
                    {g.grantedBy ? ` · by ${g.grantedBy.name}` : ' · sunrise'}
                  </span>
                  {touch ? (
                    <span className="ml-auto flex gap-3">
                      <RevokeButton grantId={g.id} />
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-slate-500">{g.reason}</p>
                {touch ? (
                  <ChangeGrant
                    personId={person.id}
                    grantId={g.id}
                    roles={roleOptions}
                    groups={groupOptions}
                    properties={propertyOptions}
                    initial={{
                      roleKey: g.roleKey,
                      scope: g.scope,
                      scopeRef: g.scopeRef ?? '',
                      downstream: down as Partial<Record<'inspire' | 'inspiredrev', string>>,
                      downstreamAccess: revAccess.length ? { inspiredrev: revAccess } : {},
                    }}
                  />
                ) : null}
              </li>
            );
          })}
          {live.length === 0 ? <li className="py-3 text-sm text-slate-500">No live access.</li> : null}
          {elsewhere > 0 ? (
            <li className="py-3 text-xs text-slate-500">
              Also has access at {elsewhere} other place{elsewhere === 1 ? '' : 's'} you don’t look after. MHG
              corporate changes that.
            </li>
          ) : null}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          To add another grant, use Grant access on People with this email.
        </p>
      </section>

      <section className="mt-4 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Delivered to</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {delivery.map((d) => (
            <li key={d.subscriber}>
              <span className="font-medium">{APP_LABEL[d.subscriber] ?? d.subscriber}</span>{' '}
              <span className={d.state === 'current' ? 'text-success-700' : 'text-warning-700'}>{d.state}</span>
              {d.lastError ? <span className="ml-2 text-xs text-danger-600">{d.lastError}</span> : null}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          Changes take effect in Inspire and InspiredREV at the person’s next sign-in.
        </p>
      </section>

      {canManage ? (
        <div className="mt-4 grid gap-4">
          <ProfileForm personId={person.id} name={person.name} email={person.email} />
          <div className="grid gap-4 sm:grid-cols-2">
            <StatusForm personId={person.id} status={person.status} isSelf={actor?.id === person.id} />
            <ResetPasswordForm personId={person.id} disabled={person.status === 'offboarded'} />
          </div>
        </div>
      ) : null}

      {closed.length > 0 ? (
        <details className="mt-4 rounded-lg bg-white p-5 shadow-sm">
          <summary className="cursor-pointer text-sm text-slate-600">
            {closed.length} closed grant{closed.length === 1 ? '' : 's'}
          </summary>
          <ul className="mt-2 space-y-1">
            {closed.map((g) => (
              <li key={g.id} className="text-xs text-slate-500">
                {g.role.name} · {g.scope}
                {g.scopeRef ? ` · ${g.scopeRef}` : ''} · {g.effectiveFrom.toISOString().slice(0, 10)} →{' '}
                {g.effectiveTo?.toISOString().slice(0, 10)} · {g.reason}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
