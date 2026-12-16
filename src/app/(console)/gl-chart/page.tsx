import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ADMIN_OPS, type GlChartView } from '../../../corporate/contract.ts';
import { Unreachable } from '../room-types/tabs.tsx';
import { AccountButton, MappingForm, RemoveMapping } from './forms.tsx';
import { ROLE_LABEL } from './labels.ts';

export const dynamic = 'force-dynamic';

/**
 * The GL chart and org-wide mappings (docs/01 §3.2). Held in Inspire, which
 * turns each hotel's business date into a journal the accounting system
 * imports; edited here. A hotel's own overrides stay with its GM in Inspire.
 */
export default async function GlChartPage() {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('gl.manage')) notFound();

  const reply = await callConsumer<GlChartView>('inspire', ADMIN_OPS.glChart, actor);

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">GL chart</h1>
          <p className="mt-1 text-sm text-slate-600">
            A mirror of the accounting system’s chart, and the default mapping every hotel journals through. Inspire is
            not the book of record. A GM can still override a mapping for their own hotel in Inspire.
          </p>
        </div>
        {reply.ok ? <AccountButton /> : null}
      </div>

      {!reply.ok ? (
        <Unreachable error={reply.error} />
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Accounts ({reply.data.accounts.length})</h2>
            {reply.data.accounts.length === 0 ? (
              <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">
                No accounts yet. Add them to turn on the nightly journal export.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Number</th>
                      <th className="px-4 py-2 font-medium">Name</th>
                      <th className="px-4 py-2 font-medium">Kind</th>
                      <th className="px-4 py-2 font-medium">Role</th>
                      <th className="px-4 py-2 font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reply.data.accounts.map((a) => (
                      <tr key={a.id} className={a.active ? undefined : 'text-slate-400'}>
                        <td className="px-4 py-2 font-mono">{a.code}</td>
                        <td className="px-4 py-2">
                          {a.name}
                          {a.active ? '' : ' (inactive)'}
                        </td>
                        <td className="px-4 py-2 capitalize">{a.kind}</td>
                        <td className="px-4 py-2">{a.role ? ROLE_LABEL[a.role] ?? a.role : '—'}</td>
                        <td className="px-4 py-2 text-right">
                          <AccountButton account={a} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Org-wide mappings</h2>
              <p className="mt-1 text-xs text-slate-600">
                One row per transaction group is enough for the export to work. Tighten to a subgroup or a single code
                when the accountant asks for more detail.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {reply.data.groups.map((g) => (
                <span
                  key={g.code}
                  className={`rounded px-2 py-1 ${g.mapped ? 'bg-success-50 text-success-700' : 'bg-warning-50 text-warning-800'}`}
                >
                  {g.code} {g.name} · {g.mapped ? 'mapped' : 'not mapped'}
                </span>
              ))}
            </div>
            {reply.data.accounts.some((a) => a.active) ? (
              <div className="rounded-lg bg-white p-5 shadow-sm">
                <MappingForm accounts={reply.data.accounts} />
              </div>
            ) : null}
            {reply.data.mappings.length > 0 ? (
              <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Scope</th>
                      <th className="px-4 py-2 font-medium">Number</th>
                      <th className="px-4 py-2 font-medium">Journals to</th>
                      <th className="px-4 py-2 font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reply.data.mappings.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-2 capitalize">{m.scope}</td>
                        <td className="px-4 py-2 font-mono">{m.targetCode}</td>
                        <td className="px-4 py-2">{m.account}</td>
                        <td className="px-4 py-2 text-right">
                          <RemoveMapping mappingId={m.id} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
