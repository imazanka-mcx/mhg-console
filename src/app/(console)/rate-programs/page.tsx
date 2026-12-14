import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { PROGRAM_OPS, type ProgramsOverview, type WaiverView } from '../../../corporate/contract.ts';
import { Unreachable } from '../room-types/tabs.tsx';
import { DecideWaiverForm, ProgramButton } from './forms.tsx';

export const dynamic = 'force-dynamic';

function sells(start: string | null, end: string | null): string {
  if (!start && !end) return 'Always';
  return `${start ?? '…'} → ${end ?? '…'}`;
}

/**
 * Chain and brand rate programs (docs/01 §3.2). Held in InspiredREV, which
 * turns each into a rate plan at every enrolled hotel; written and decided
 * here. Waivers come first: they are someone waiting on corporate.
 */
export default async function RateProgramsPage() {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('programs.manage')) notFound();

  const [overview, waivers] = await Promise.all([
    callConsumer<ProgramsOverview>('inspiredrev', PROGRAM_OPS.list, actor),
    callConsumer<WaiverView[]>('inspiredrev', PROGRAM_OPS.waivers, actor),
  ]);

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Rate programs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Chain and brand rates every hotel in scope sells, like BAR, AAA and Military. Hotels are enrolled by default
            and can’t change a program; they can only ask for a waiver, which you decide here.
          </p>
        </div>
        {overview.ok ? (
          <ProgramButton brands={overview.data.brands} hasBar={overview.data.programs.some((p) => p.kind === 'bar' && p.status === 'active')} />
        ) : null}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Waivers waiting{waivers.ok ? ` (${waivers.data.length})` : ''}</h2>
        {!waivers.ok ? (
          <Unreachable error={waivers.error} />
        ) : waivers.data.length === 0 ? (
          <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">No waivers waiting.</p>
        ) : (
          <ul className="space-y-3">
            {waivers.data.map((w) => (
              <li key={w.id} className="rounded-lg bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="text-sm text-slate-900">
                    <span className="font-mono font-semibold">{w.propCode}</span> {w.propertyName} asks to{' '}
                    {w.kind === 'opt_out' ? 'opt out of' : 'alter'}{' '}
                    <Link href={`/rate-programs/${w.programId}`} className="font-mono text-brand-600 hover:underline">
                      {w.programCode}
                    </Link>
                    {w.kind === 'alteration' && w.requested ? `: ${w.requested}` : ''}.
                  </p>
                  <span className="ml-auto text-xs text-slate-500">
                    {w.requestedBy ? `${w.requestedBy} · ` : ''}
                    {w.createdAt.slice(0, 10)}
                  </span>
                </div>
                <p className="mt-2 rounded bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  <span className="text-xs font-medium text-slate-500">Why: </span>
                  {w.reason}
                </p>
                <p className="mt-2 text-xs text-slate-500">{w.programCode} keeps selling as written until you decide.</p>
                <div className="mt-3 max-w-xl">
                  <DecideWaiverForm waiverId={w.id} programId={w.programId} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Programs</h2>
        {!overview.ok ? (
          <Unreachable error={overview.error} />
        ) : overview.data.programs.length === 0 ? (
          <p className="rounded-lg bg-white p-5 text-sm text-slate-600 shadow-sm">No programs yet. Start with the chain BAR.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Code</th>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Applies to</th>
                  <th className="px-4 py-2 font-medium">Price</th>
                  <th className="px-4 py-2 font-medium">Sells</th>
                  <th className="px-4 py-2 font-medium" title="Enrolled · opted out · altered">
                    Hotels
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.data.programs.map((p) => (
                  <tr key={p.id} className={p.status === 'discontinued' ? 'text-slate-400' : undefined}>
                    <td className="px-4 py-2 font-mono font-medium">
                      <Link href={`/rate-programs/${p.id}`} className="text-brand-600 hover:underline">
                        {p.code}
                      </Link>
                    </td>
                    <td className="px-4 py-2">
                      {p.name}
                      {p.status === 'discontinued' ? ' (discontinued)' : ''}
                    </td>
                    <td className="px-4 py-2">{p.scope === 'chain' ? 'Chain' : p.brandName ?? p.brandCode}</td>
                    <td className="px-4 py-2">{p.price}</td>
                    <td className="px-4 py-2">{sells(p.sellStart, p.sellEnd)}</td>
                    <td className="whitespace-nowrap px-4 py-2">
                      {p.counts.enrolled} enrolled
                      {p.counts.optedOut ? ` · ${p.counts.optedOut} opted out` : ''}
                      {p.counts.altered ? ` · ${p.counts.altered} altered` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
