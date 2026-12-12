import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../../auth/access.ts';
import { currentActor } from '../../../../auth/actor.ts';
import { callConsumer } from '../../../../corporate/call.ts';
import { ROOM_TYPE_OPS, type CodingStandardView } from '../../../../corporate/contract.ts';
import { CodeValueForm, CodeValueToggle } from '../forms.tsx';
import { RoomTypeTabs, Unreachable } from '../tabs.tsx';

export const dynamic = 'force-dynamic';

/**
 * The room type coding standard (docs/01 §3.2): which letter means what in
 * each position of a code. Inspire holds it and checks every room type code
 * against it; it is edited only here. Letters are retired, never deleted, so
 * codes already built from them still read.
 */
export default async function CodingStandardPage() {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('standards.manage')) notFound();

  const reply = await callConsumer<CodingStandardView>('inspire', ROOM_TYPE_OPS.coding, actor);

  return (
    <div className="max-w-5xl">
      <RoomTypeTabs current="coding" canDecide={held.has('roomtypes.manage')} canCode />
      {!reply.ok ? (
        <Unreachable error={reply.error} />
      ) : reply.data.positions.length === 0 ? (
        <p className="rounded-lg bg-white p-6 text-sm text-slate-600 shadow-sm">
          Inspire has no coding standard yet. It is seeded when Inspire’s organization is set up.
        </p>
      ) : (
        <div className="space-y-4">
          {reply.data.positions.map((p) => (
            <section key={p.position} className="rounded-lg bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Position {p.position}: {p.name}
                </h2>
                <span className="text-xs text-slate-500">{p.required ? 'required' : 'optional'}</span>
              </div>
              {p.description ? <p className="mt-1 text-xs text-slate-600">{p.description}</p> : null}
              <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {p.values.map((v) => (
                  <li key={v.letter} className={`flex items-center gap-2 ${v.active ? '' : 'text-slate-400'}`}>
                    <span className="w-5 font-mono font-semibold">{v.letter}</span>
                    <span className={v.active ? 'text-slate-700' : 'line-through'}>{v.meaning}</span>
                    <CodeValueToggle position={p.position} letter={v.letter} active={v.active} />
                  </li>
                ))}
              </ul>
              <CodeValueForm position={p.position} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
