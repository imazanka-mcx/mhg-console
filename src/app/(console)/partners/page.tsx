import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { PARTNER_OPS, type CnrView, type InspireCnrView } from '../../../corporate/contract.ts';
import { Unreachable } from '../room-types/tabs.tsx';
import { PartnerButton, SyncButton } from './forms.tsx';
import { TYPE_LABEL } from './labels.ts';

export const dynamic = 'force-dynamic';

/** What Inspire's global row says that the master doesn't, in a few words. */
function drift(c: CnrView, row: InspireCnrView | undefined): string | null {
  if (!row) return 'Not in Inspire yet';
  if (c.inspireCompanyId !== row.id || c.linked < c.hotels) {
    return c.hotels ? `Linked at ${c.linked} of ${c.hotels} hotels` : null;
  }
  const keys = ['name', 'type', 'accountNo', 'contactName', 'contactEmail', 'contactPhone', 'notes', 'active'] as const;
  return keys.some((k) => c[k] !== row[k]) ? 'Inspire differs from the master' : null;
}

/**
 * CNR partner companies (docs/01 §3.2): the chain's one master list, held in
 * InspiredREV and mirrored into the global company row Inspire books against.
 * Local (LNR) companies, direct bill and credit limits stay with each hotel.
 */
export default async function PartnersPage({ searchParams }: { searchParams: { ok?: string; warn?: string } }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('partners.manage')) notFound();

  const [master, inspire] = await Promise.all([
    callConsumer<CnrView[]>('inspiredrev', PARTNER_OPS.list, actor),
    callConsumer<InspireCnrView[]>('inspire', PARTNER_OPS.inspireList, actor),
  ]);
  const rows = inspire.ok ? inspire.data : [];
  const masterIds = new Set(master.ok ? master.data.map((c) => c.id) : []);
  const inspireOnly = master.ok ? rows.filter((r) => !r.revCompanyId || !masterIds.has(r.revCompanyId)) : [];

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Partner companies</h1>
          <p className="mt-1 text-sm text-slate-600">
            The chain’s master list of negotiated (CNR) accounts. Every hotel books against these. Each hotel still adds
            its own local accounts and decides direct bill and credit limits for every account.
          </p>
        </div>
        {master.ok ? <PartnerButton label="+ New company" /> : null}
      </div>

      {searchParams.ok ? <p className="rounded-lg bg-success-50 p-4 text-sm text-success-700">{searchParams.ok}</p> : null}
      {searchParams.warn ? <p className="rounded-lg bg-warning-50 p-4 text-sm text-warning-800">{searchParams.warn}</p> : null}

      {!inspire.ok ? (
        <p className="rounded-lg bg-warning-50 p-4 text-sm text-warning-800">
          Inspire didn’t answer ({inspire.error}). You can still edit the master list; Inspire catches up when you sync.
        </p>
      ) : null}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Master list{master.ok ? ` (${master.data.length})` : ''}</h2>
        {!master.ok ? (
          <Unreachable error={master.error} />
        ) : master.data.length === 0 ? (
          <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">No CNR companies yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Company</th>
                  <th className="px-4 py-2 font-medium">Type</th>
                  <th className="px-4 py-2 font-medium">Account</th>
                  <th className="px-4 py-2 font-medium">Contact</th>
                  <th className="px-4 py-2 font-medium">Inspire</th>
                  <th className="px-4 py-2 font-medium" title="Hotels reporting an item 120+ days past due">
                    Past due 120+
                  </th>
                  <th className="px-4 py-2 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {master.data.map((c) => {
                  const row = rows.find((r) => r.revCompanyId === c.id);
                  const behind = inspire.ok ? drift(c, row) : null;
                  return (
                    <tr key={c.id} className={c.active ? 'align-top' : 'align-top text-slate-400'}>
                      <td className="px-4 py-2 font-medium">
                        {c.name}
                        {c.active ? '' : ' (inactive)'}
                      </td>
                      <td className="px-4 py-2">{TYPE_LABEL[c.type] ?? c.type}</td>
                      <td className="px-4 py-2 font-mono">{c.accountNo || '—'}</td>
                      <td className="px-4 py-2">{c.contactName || c.contactEmail || '—'}</td>
                      <td className="px-4 py-2">
                        {!inspire.ok ? (
                          <span className="text-slate-500">Unknown</span>
                        ) : behind ? (
                          <div className="space-y-1">
                            <span className="text-xs text-warning-800">{behind}</span>
                            <SyncButton companyId={c.id} />
                          </div>
                        ) : (
                          <span className="text-xs text-success-700">In step{c.hotels ? ` at ${c.hotels} hotels` : ''}</span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {c.pastDue120 ? (
                          <span className="rounded bg-warning-100 px-1.5 py-0.5 text-xs text-warning-800">
                            {c.pastDue120} hotel{c.pastDue120 === 1 ? '' : 's'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <PartnerButton
                          quiet
                          label="Edit"
                          prefill={{
                            companyId: c.id,
                            name: c.name, type: c.type, accountNo: c.accountNo, contactName: c.contactName,
                            contactEmail: c.contactEmail, contactPhone: c.contactPhone, notes: c.notes, active: c.active,
                            ...(row ? { address: row.address, commissionBps: row.commissionBps } : {}),
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {inspireOnly.length > 0 ? (
        <section>
          <h2 className="mb-1 text-sm font-semibold text-slate-900">Only in Inspire ({inspireOnly.length})</h2>
          <p className="mb-3 text-xs text-slate-600">
            Chain-wide accounts Inspire has that the master list doesn’t. Hotels can still book them. Add each one to the
            master list to keep it, so Inspire follows the master from then on.
          </p>
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {inspireOnly.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 font-medium">{r.name}</td>
                    <td className="px-4 py-2">{TYPE_LABEL[r.type] ?? r.type}</td>
                    <td className="px-4 py-2 font-mono">{r.accountNo || '—'}</td>
                    <td className="px-4 py-2 text-right">
                      <PartnerButton
                        quiet
                        label="Add to master list"
                        prefill={{
                          adoptInspireId: r.id,
                          name: r.name, type: r.type, accountNo: r.accountNo, contactName: r.contactName,
                          contactEmail: r.contactEmail, contactPhone: r.contactPhone, notes: r.notes, active: r.active,
                          address: r.address, commissionBps: r.commissionBps,
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
