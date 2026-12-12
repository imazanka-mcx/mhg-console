import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ROOM_TYPE_OPS, type RoomTypeFields, type RoomTypeRequestView } from '../../../corporate/contract.ts';
import { DecideForm } from './forms.tsx';
import { RoomTypeTabs, Unreachable } from './tabs.tsx';

export const dynamic = 'force-dynamic';

const TYPE_STYLE: Record<string, string> = {
  add: 'bg-success-50 text-success-700 ring-success-200',
  modify: 'bg-brand-50 text-brand-700 ring-brand-200',
  discontinue: 'bg-danger-50 text-danger-700 ring-danger-200',
};

const FIELDS: { key: keyof RoomTypeFields; label: string }[] = [
  { key: 'code', label: 'Code' },
  { key: 'name', label: 'Name' },
  { key: 'baseOccupancy', label: 'Base occ.' },
  { key: 'maxOccupancy', label: 'Max occ.' },
  { key: 'bedConfig', label: 'Beds' },
  { key: 'displayOrder', label: 'Display order' },
  { key: 'crsShort', label: 'CRS short' },
  { key: 'crs1', label: 'CRS1' },
  { key: 'crs2', label: 'CRS2' },
  { key: 'crs3', label: 'CRS3' },
];

function day(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '—';
}

/** Proposed values, with what changes against the current type marked. */
function Proposal({ r }: { r: RoomTypeRequestView }) {
  if (r.type === 'discontinue') {
    return (
      <p className="text-sm text-slate-700">
        Stop selling <span className="font-mono">{r.code}</span> {r.name}
        {r.current ? ` (${r.current.rooms} ${r.current.rooms === 1 ? 'room' : 'rooms'} assigned to it today)` : ''}.
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
      {FIELDS.map(({ key, label }) => {
        const next = String(r[key] ?? '');
        const was = r.current ? String(r.current[key] ?? '') : null;
        const changed = was !== null && was !== next;
        if (!next && !changed) return null;
        return (
          <div key={key}>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className={changed ? 'font-medium text-slate-900' : 'text-slate-700'}>
              {changed ? <span className="mr-1 text-slate-400 line-through">{was || '—'}</span> : null}
              <span className={key === 'code' ? 'font-mono' : undefined}>{next || '—'}</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default async function RoomTypeRequestsPage() {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('roomtypes.manage')) notFound();

  const [pending, decided] = await Promise.all([
    callConsumer<RoomTypeRequestView[]>('inspire', ROOM_TYPE_OPS.requests, actor, { status: 'pending' }),
    callConsumer<RoomTypeRequestView[]>('inspire', ROOM_TYPE_OPS.requests, actor, { status: 'decided' }),
  ]);

  return (
    <div className="max-w-5xl">
      <RoomTypeTabs current="requests" canDecide canCode={held.has('standards.manage')} />

      {!pending.ok ? (
        <Unreachable error={pending.error} />
      ) : pending.data.length === 0 ? (
        <p className="rounded-lg bg-white p-6 text-sm text-slate-600 shadow-sm">No room type requests waiting.</p>
      ) : (
        <ul className="space-y-4">
          {pending.data.map((r) => (
            <li key={r.id} className="rounded-lg bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TYPE_STYLE[r.type] ?? ''}`}>
                  {r.type}
                </span>
                <span className="font-mono text-sm font-semibold text-slate-900">{r.code}</span>
                <span className="text-sm text-slate-600">
                  {r.propertyId ? (
                    <Link href={`/portfolio/${r.propertyId}/room-types`} className="text-brand-600 hover:underline">
                      {r.propCode}
                    </Link>
                  ) : (
                    <span className="font-mono">{r.propCode}</span>
                  )}{' '}
                  {r.propertyName}
                </span>
                <span className="ml-auto text-xs text-slate-500">
                  {r.submittedBy} · {day(r.createdAt)}
                </span>
              </div>
              <div className="mt-4">
                <Proposal r={r} />
              </div>
              {r.rationale ? (
                <p className="mt-3 rounded bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  <span className="text-xs font-medium text-slate-500">Why: </span>
                  {r.rationale}
                </p>
              ) : null}
              <div className="mt-4 max-w-xl">
                <DecideForm requestId={r.id} propertyId={r.propertyId} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-2 mt-10 text-sm font-semibold text-slate-900">Recently decided</h2>
      {!decided.ok ? (
        <Unreachable error={decided.error} />
      ) : decided.data.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing decided yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Hotel</th>
                <th className="px-4 py-2 font-medium">Request</th>
                <th className="px-4 py-2 font-medium">Decision</th>
                <th className="px-4 py-2 font-medium">Note</th>
                <th className="px-4 py-2 font-medium">Decided</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {decided.data.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 font-mono">{r.propCode}</td>
                  <td className="px-4 py-2">
                    {r.type} <span className="font-mono">{r.code}</span>
                  </td>
                  <td className={`px-4 py-2 ${r.status === 'approved' ? 'text-success-700' : 'text-slate-600'}`}>{r.status}</td>
                  <td className="px-4 py-2 text-slate-600">{r.reviewNote || '—'}</td>
                  <td className="px-4 py-2 text-slate-600">
                    {day(r.decidedAt)}
                    {r.reviewedBy ? ` · ${r.reviewedBy}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
