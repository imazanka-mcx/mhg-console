import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../../../auth/access.ts';
import { currentActor } from '../../../../../auth/actor.ts';
import { callConsumer } from '../../../../../corporate/call.ts';
import { ROOM_TYPE_OPS, type PropertyRoomTypes } from '../../../../../corporate/contract.ts';
import { prisma } from '../../../../../db.ts';
import { GrandfatherButton, RoomTypeButton } from '../../../room-types/forms.tsx';
import { Unreachable } from '../../../room-types/tabs.tsx';

export const dynamic = 'force-dynamic';

/**
 * One hotel's room types, as Inspire holds them (docs/01 §3.2). Corporate edits
 * and onboards them here; the hotel asks for changes from Inspire, and those
 * requests are decided on /room-types.
 */
export default async function PropertyRoomTypesPage({ params }: { params: { id: string } }) {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('roomtypes.manage')) notFound();

  const property = await prisma.property.findUnique({ where: { id: params.id }, select: { id: true, code: true, name: true } });
  if (!property) notFound();

  const reply = await callConsumer<PropertyRoomTypes>('inspire', ROOM_TYPE_OPS.property, actor, { propertyId: property.id });

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            <span className="font-mono">{property.code}</span> room types
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {property.name}. Held in Inspire; changes here go live there as soon as you save.
          </p>
        </div>
        <Link href={`/portfolio/${property.id}`} className="shrink-0 text-sm text-brand-600 hover:underline">
          ← {property.code}
        </Link>
      </div>

      {!reply.ok ? (
        <Unreachable error={reply.error} />
      ) : !reply.data.stoodUp ? (
        <p className="rounded-lg bg-white p-6 text-sm text-slate-600 shadow-sm">
          Inspire hasn’t stood this hotel up yet, so it has no room types. Stand it up from its portfolio page first.
        </p>
      ) : (
        <>
          {reply.data.pending.length ? (
            <div className="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">
              {reply.data.pending.length} {reply.data.pending.length === 1 ? 'request' : 'requests'} from this hotel{' '}
              {reply.data.pending.length === 1 ? 'is' : 'are'} waiting:{' '}
              {reply.data.pending.map((r) => `${r.type} ${r.code}`).join(', ')}.{' '}
              <Link href="/room-types" className="font-medium underline">
                Decide them
              </Link>
            </div>
          ) : null}

          <div className="flex justify-end">
            <RoomTypeButton propertyId={property.id} />
          </div>

          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Code</th>
                  <th className="px-4 py-2 font-medium">Name</th>
                  <th className="px-4 py-2 font-medium">Occupancy</th>
                  <th className="px-4 py-2 font-medium">Order</th>
                  <th className="px-4 py-2 font-medium">Rooms</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reply.data.roomTypes.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      No room types yet.
                    </td>
                  </tr>
                ) : (
                  reply.data.roomTypes.map((rt) => (
                    <tr key={rt.id} className={rt.status === 'discontinued' ? 'text-slate-400' : undefined}>
                      <td className="px-4 py-2 font-mono font-medium">
                        {rt.code}
                        {rt.grandfathered ? (
                          <span className="ml-2 rounded bg-gold-50 px-1.5 py-0.5 font-sans text-xs font-normal text-gold-800" title="Exempt from the coding standard while its code is unchanged">
                            grandfathered
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-2">
                        {rt.name}
                        {rt.crsShort ? <div className="text-xs text-slate-500">{rt.crsShort}</div> : null}
                      </td>
                      <td className="px-4 py-2">
                        {rt.baseOccupancy}–{rt.maxOccupancy}
                      </td>
                      <td className="px-4 py-2">{rt.displayOrder}</td>
                      <td className="px-4 py-2">{rt.rooms}</td>
                      <td className="px-4 py-2">{rt.status}</td>
                      <td className="px-4 py-2 text-right align-top">
                        <div className="flex items-start justify-end gap-4 whitespace-nowrap">
                          <GrandfatherButton propertyId={property.id} roomTypeId={rt.id} grandfathered={rt.grandfathered} />
                          <RoomTypeButton propertyId={property.id} roomType={rt} />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
