import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../../../auth/access.ts';
import { currentActor } from '../../../../../auth/actor.ts';
import { callConsumer } from '../../../../../corporate/call.ts';
import { ADMIN_OPS, type IntegrationsView } from '../../../../../corporate/contract.ts';
import { prisma } from '../../../../../db.ts';
import {
  redeliverAction,
  rosterAction,
  sweepAction,
  toggleKeyAction,
  toggleWebhookAction,
} from '../../../integrations/actions.ts';
import { NewKeyButton, NewWebhookButton, RowAction } from '../../../integrations/forms.tsx';
import { Unreachable } from '../../../room-types/tabs.tsx';

export const dynamic = 'force-dynamic';

function when(iso: string | null): string {
  return iso ? iso.slice(0, 16).replace('T', ' ') : 'never';
}

/** One hotel's integration keys and webhooks, held in its Inspire (docs/01 §3.2). */
export default async function PropertyIntegrationsPage({ params }: { params: { id: string } }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('integrations.manage')) notFound();

  const property = await prisma.property.findUnique({ where: { id: params.id }, select: { id: true, code: true, name: true } });
  if (!property) notFound();
  const reply = await callConsumer<IntegrationsView>('inspire', ADMIN_OPS.integrations, actor, { propertyId: property.id });
  const pid = { propertyId: property.id };

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            <span className="font-mono">{property.code}</span> integrations
          </h1>
          <p className="mt-1 text-sm text-slate-600">{property.name}. Held in this hotel’s Inspire.</p>
        </div>
        <Link href="/integrations" className="shrink-0 text-sm text-brand-600 hover:underline">
          ← All hotels
        </Link>
      </div>

      {!reply.ok ? (
        <Unreachable error={reply.error} />
      ) : !reply.data.stoodUp ? (
        <p className="rounded-lg bg-white p-6 text-sm text-slate-600 shadow-sm">
          Inspire hasn’t stood this hotel up yet, so there is nothing to connect. Stand it up first.
        </p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            Inspire property id <span className="font-mono">{reply.data.inspirePropertyId}</span>. Systems that send
            webhooks to Inspire match on it.
          </p>

          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-sm font-semibold text-slate-900">API keys</h2>
              <NewKeyButton propertyId={property.id} />
            </div>
            {reply.data.keys.length === 0 ? (
              <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">No keys yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Name</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Last used (UTC)</th>
                      <th className="px-4 py-2 font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reply.data.keys.map((k) => (
                      <tr key={k.id} className={k.active ? undefined : 'text-slate-400'}>
                        <td className="px-4 py-2 font-medium">{k.name}</td>
                        <td className="px-4 py-2">{k.active ? 'On' : 'Off'}</td>
                        <td className="px-4 py-2">{when(k.lastUsedAt)}</td>
                        <td className="px-4 py-2 text-right">
                          <RowAction action={toggleKeyAction} fields={{ ...pid, keyId: k.id }} idle={k.active ? 'Turn off' : 'Turn on'} busy="…" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Webhook endpoints</h2>
              <NewWebhookButton propertyId={property.id} />
            </div>
            {reply.data.endpoints.length === 0 ? (
              <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">No endpoints yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Name</th>
                      <th className="px-4 py-2 font-medium">URL</th>
                      <th className="px-4 py-2 font-medium">Events</th>
                      <th className="px-4 py-2 font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reply.data.endpoints.map((e) => (
                      <tr key={e.id} className={e.active ? undefined : 'text-slate-400'}>
                        <td className="px-4 py-2 font-medium">
                          {e.name}
                          {e.active ? '' : ' (paused)'}
                        </td>
                        <td className="max-w-xs truncate px-4 py-2 font-mono text-xs">{e.url}</td>
                        <td className="px-4 py-2 font-mono text-xs">{e.events.length ? e.events.join(', ') : 'all'}</td>
                        <td className="px-4 py-2 text-right">
                          <RowAction action={toggleWebhookAction} fields={{ ...pid, endpointId: e.id }} idle={e.active ? 'Pause' : 'Resume'} busy="…" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Recent deliveries
                {reply.data.failed || reply.data.exhausted
                  ? ` · ${reply.data.failed} retrying, ${reply.data.exhausted} gave up`
                  : ''}
              </h2>
              <RowAction action={sweepAction} fields={pid} idle="Retry everything due now" busy="Retrying…" />
            </div>
            {reply.data.deliveries.length === 0 ? (
              <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">No deliveries yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">When (UTC)</th>
                      <th className="px-4 py-2 font-medium">Endpoint</th>
                      <th className="px-4 py-2 font-medium">Event</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Error</th>
                      <th className="px-4 py-2 font-medium">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reply.data.deliveries.map((d) => (
                      <tr key={d.id}>
                        <td className="whitespace-nowrap px-4 py-2">{when(d.createdAt)}</td>
                        <td className="px-4 py-2">{d.endpoint}</td>
                        <td className="px-4 py-2 font-mono text-xs">{d.event}</td>
                        <td className="px-4 py-2">
                          {d.status} ({d.attempts})
                        </td>
                        <td className="max-w-xs truncate px-4 py-2 text-xs text-slate-500">{d.lastError || '—'}</td>
                        <td className="px-4 py-2 text-right">
                          {d.status !== 'delivered' ? (
                            <RowAction action={redeliverAction} fields={{ ...pid, deliveryId: d.id }} idle="Send again" busy="Sending…" />
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Housekeeping roster</h2>
            <p className="mt-1 text-sm text-slate-600">
              {reply.data.rosterSource === 'opscore'
                ? 'Managed in OpsCore, which pushes attendants to Inspire. Hand it back only when OpsCore is unlinked here; turn off its key first, or its next push takes the roster back.'
                : 'Managed in Inspire.'}
            </p>
            {reply.data.rosterSource === 'opscore' ? (
              <div className="mt-3">
                <RowAction action={rosterAction} fields={pid} idle="Hand the roster back to Inspire" busy="Working…" />
              </div>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
