import Link from 'next/link';
import { notFound } from 'next/navigation';

import { permissionsAt } from '../../../auth/access.ts';
import { currentActor } from '../../../auth/actor.ts';
import { prisma } from '../../../db.ts';

export const dynamic = 'force-dynamic';

/**
 * Integrations, hotel by hotel (docs/01 §3.2). Keys and webhooks belong to one
 * hotel's Inspire, so this page only picks the hotel.
 */
export default async function IntegrationsIndex() {
  const actor = await currentActor();
  const held = actor ? await permissionsAt(actor.id) : new Set<string>();
  if (!actor || !held.has('integrations.manage')) notFound();

  const properties = await prisma.property.findMany({
    where: { status: { not: 'retired' } },
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true, status: true },
  });

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Integrations</h1>
        <p className="mt-1 text-sm text-slate-600">
          Keys other systems use to call a hotel’s Inspire (InspiredREV, OpsCore), and the webhooks Inspire sends room
          events to. Pick a hotel.
        </p>
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {properties.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 font-mono font-medium">{p.code}</td>
                <td className="px-4 py-2">{p.name}</td>
                <td className="px-4 py-2 text-slate-500">{p.status}</td>
                <td className="px-4 py-2 text-right">
                  <Link href={`/portfolio/${p.id}/integrations`} className="text-xs font-medium text-brand-600 hover:underline">
                    Keys and webhooks →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
