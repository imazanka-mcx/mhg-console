import { redirect } from 'next/navigation';

import { permissionsAt } from '../auth/access.ts';
import { currentActor } from '../auth/actor.ts';

/**
 * Corporate lands on Portfolio. A GM or regional GM, who sees only People
 * (docs/01 §2.10), lands there instead.
 */
export default async function Home() {
  const actor = await currentActor();
  if (!actor) redirect('/login');
  const held = await permissionsAt(actor.id);
  redirect(held.has('property.read') ? '/portfolio' : '/people');
}
