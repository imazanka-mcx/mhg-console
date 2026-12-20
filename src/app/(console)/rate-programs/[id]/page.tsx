import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../../auth/access.ts';
import { currentActor } from '../../../../auth/actor.ts';
import { callConsumer } from '../../../../corporate/call.ts';
import { PROGRAM_OPS, type ProgramDetail, type ProgramsOverview } from '../../../../corporate/contract.ts';
import { Unreachable } from '../../room-types/tabs.tsx';
import { KeepAlterationButton, ProgramButton, RevokeButton } from '../forms.tsx';

export const dynamic = 'force-dynamic';

const STATUS: Record<string, string> = { enrolled: 'Enrolled', opted_out: 'Opted out by waiver', altered: 'Altered' };

/** One program: what it is, and where it stands at every hotel in scope. */
export default async function RateProgramPage({ params }: { params: { id: string } }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('programs.manage')) notFound();

  const [detail, overview] = await Promise.all([
    callConsumer<ProgramDetail>('inspiredrev', PROGRAM_OPS.detail, actor, { programId: params.id }),
    callConsumer<ProgramsOverview>('inspiredrev', PROGRAM_OPS.list, actor),
  ]);
  if (!detail.ok) {
    return (
      <div className="space-y-4">
        <Link href="/rate-programs" className="text-sm text-brand-600 hover:underline">
          ← Rate programs
        </Link>
        <Unreachable error={detail.error} />
      </div>
    );
  }
  const p = detail.data.program;
  // Hotels are listed by code, not name, like the rest of the console.
  const enrollments = [...detail.data.enrollments].sort((a, b) => a.propCode.localeCompare(b.propCode));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold text-slate-900">{p.code}</h1>
            {p.status === 'discontinued' ? (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">discontinued</span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {p.name} · {p.scope === 'chain' ? 'every MHG hotel' : `${p.brandName ?? p.brandCode} hotels`} · {p.price}
            {p.sellStart || p.sellEnd ? ` · sells ${p.sellStart ?? '…'} → ${p.sellEnd ?? '…'}` : ''} · version {p.version}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <Link href="/rate-programs" className="text-sm text-brand-600 hover:underline">
            ← Rate programs
          </Link>
          {overview.ok ? (
            <ProgramButton program={p} brands={overview.data.brands} hasBar={overview.data.programs.some((x) => x.kind === 'bar' && x.status === 'active')} />
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">Hotel</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Latest waiver</th>
              <th className="px-4 py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {enrollments.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  No hotels in scope yet.
                </td>
              </tr>
            ) : (
              enrollments.map((e) => (
                <tr key={e.id} className={e.inScope ? undefined : 'text-slate-400'}>
                  <td className="px-4 py-2">
                    <span className="font-mono font-medium">{e.propCode}</span> {e.propertyName}
                  </td>
                  <td className="px-4 py-2">
                    {!e.inScope ? 'Left scope (rebrand)' : e.status === 'altered' ? `Altered: ${e.alteration}` : STATUS[e.status]}
                    {e.needsReview ? (
                      <span className="ml-2 rounded bg-warning-50 px-1.5 py-0.5 text-xs text-warning-800">program changed since; review</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2 text-slate-600">
                    {e.latestWaiver
                      ? `${e.latestWaiver.kind === 'opt_out' ? 'Opt-out' : 'Alteration'}, ${e.latestWaiver.status}${e.latestWaiver.note ? `: ${e.latestWaiver.note}` : ''}`
                      : '—'}
                  </td>
                  <td className="px-4 py-2 text-right align-top">
                    {e.inScope && e.status !== 'enrolled' ? (
                      <div className="flex items-start justify-end gap-4 whitespace-nowrap">
                        {e.needsReview ? <KeepAlterationButton enrollmentId={e.id} programId={p.id} /> : null}
                        <RevokeButton enrollmentId={e.id} programId={p.id} />
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
