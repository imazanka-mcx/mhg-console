import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ADMIN_OPS, type StandUpOverview } from '../../../corporate/contract.ts';
import { Unreachable } from '../room-types/tabs.tsx';
import { listSubscribers } from '../../../shell/publish.ts';
import { CatchUpInspire, StandUpButton } from './forms.tsx';

export const dynamic = 'force-dynamic';

/**
 * Property stand-up (docs/01 §3.2). The registry issues a hotel here first;
 * Inspire then builds its PMS. Every issued code that reached Inspire and isn't
 * built yet waits at the top.
 */
export default async function StandUpPage({ searchParams }: { searchParams: { ok?: string } }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('property.standup')) notFound();

  const [reply, stream] = await Promise.all([
    callConsumer<StandUpOverview>('inspire', ADMIN_OPS.standUpList, actor),
    listSubscribers(),
  ]);
  // A newly issued hotel only waits here once its shell reached Inspire.
  const inspire = stream.subs.find((s) => s.name === 'inspire' && s.active);
  const behind = inspire && inspire.cursor < stream.head ? stream.head - inspire.cursor : 0;
  const today = new Date().toISOString().slice(0, 10);
  // Hotels are listed by code, not name, like the rest of the console.
  const awaiting = reply.ok ? [...reply.data.awaiting].sort((a, b) => a.innCode.localeCompare(b.innCode)) : [];
  const built = reply.ok ? [...reply.data.built].sort((a, b) => a.code.localeCompare(b.code)) : [];

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Stand-up</h1>
          <p className="mt-1 text-sm text-slate-600">
            Build a hotel’s PMS in Inspire once its code is issued here. Its people come next, from People.
          </p>
        </div>
        {reply.ok ? <StandUpButton today={today} /> : null}
      </div>

      {behind && inspire ? (
        <div className="space-y-3 rounded-lg bg-warning-50 p-4 text-sm text-warning-800">
          <p>
            Inspire hasn’t received the latest {behind === 1 ? 'registry change' : `${behind} registry changes`}, so a
            newly issued hotel may be missing from the list below.
            {inspire.lastError ? ` Last try: ${inspire.lastError.trim().split('\n').filter(Boolean).pop()}` : ''}
          </p>
          <CatchUpInspire />
        </div>
      ) : null}

      {searchParams.ok ? <p className="rounded-lg bg-success-50 p-4 text-sm text-success-700">{searchParams.ok}</p> : null}

      {!reply.ok ? (
        <Unreachable error={reply.error} />
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Waiting to be built ({awaiting.length})</h2>
            {awaiting.length === 0 ? (
              <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">
                Every issued hotel is built. A newly issued code shows here once it reaches Inspire.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {awaiting.map((h) => (
                      <tr key={h.propertyId}>
                        <td className="px-4 py-2 font-mono font-medium">{h.innCode}</td>
                        <td className="px-4 py-2">{h.name}</td>
                        <td className="px-4 py-2 text-slate-500">
                          {[h.city, h.state].filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className="px-4 py-2 text-slate-500">{h.brandCode}</td>
                        <td className="px-4 py-2 text-right">
                          <StandUpButton hotel={h} today={today} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Built in Inspire ({built.length})</h2>
            <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">Code</th>
                    <th className="px-4 py-2 font-medium">Name</th>
                    <th className="px-4 py-2 font-medium">Rooms</th>
                    <th className="px-4 py-2 font-medium">Staff</th>
                    <th className="px-4 py-2 font-medium">Business date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {built.map((b) => (
                    <tr key={b.code}>
                      <td className="px-4 py-2 font-mono font-medium">
                        {b.propertyId ? (
                          <Link href={`/portfolio/${b.propertyId}`} className="text-brand-600 hover:underline">
                            {b.code}
                          </Link>
                        ) : (
                          b.code
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {b.name}
                        {b.propertyId ? '' : ' (outside the MHG flags)'}
                      </td>
                      <td className="px-4 py-2">{b.rooms}</td>
                      <td className="px-4 py-2">{b.staff}</td>
                      <td className="px-4 py-2">{b.businessDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
