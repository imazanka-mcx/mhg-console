import { prisma } from '../db.ts';
import { SIGNATURE_HEADER, signBody } from '../shell/contract.ts';
import { CORPORATE_CONTRACT, corporateUrlFor, type CorporateCall, type CorporateReply } from './contract.ts';

/**
 * Corporate actions on a consumer's records (docs/01 §3.2).
 *
 * The console is the screen for every above-property action; the records stay
 * with the app that runs them. One signed POST per action to the consumer's
 * /api/registry/v1/corporate, found next to its shell receiver and signed with
 * the same subscription secret. Nothing is cached or queued here: a corporate
 * decision either lands in the consumer now or is refused and nothing changed,
 * so what the console shows is always what the consumer holds.
 *
 * No `next/*` reachable from here, so a CLI could use it too.
 */

export type Consumer = 'inspire' | 'inspiredrev';

const LABEL: Record<Consumer, string> = { inspire: 'Inspire', inspiredrev: 'InspiredREV' };

export interface CallActor {
  id: string;
  name: string;
  email: string;
}

export async function callConsumer<T>(
  consumer: Consumer,
  op: string,
  actor: CallActor,
  args: Record<string, unknown> = {},
  timeoutMs = 20_000,
): Promise<CorporateReply<T>> {
  const sub = await prisma.shellSubscriber.findUnique({ where: { name: consumer } });
  if (!sub || !sub.active) {
    return { ok: false, error: `${LABEL[consumer]} isn't subscribed to the registry yet, so the console can't reach it.` };
  }
  const call: CorporateCall = {
    contract: CORPORATE_CONTRACT,
    op,
    actor: { personId: actor.id, name: actor.name, email: actor.email },
    args,
  };
  const body = JSON.stringify(call);
  try {
    const res = await fetch(corporateUrlFor(sub.url), {
      method: 'POST',
      headers: { 'content-type': 'application/json', [SIGNATURE_HEADER]: signBody(sub.secret, body) },
      body,
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    const parsed = (await res.json().catch(() => null)) as CorporateReply<T> | null;
    if (parsed && typeof parsed === 'object' && 'ok' in parsed) return parsed;
    if (res.status === 404) {
      return { ok: false, error: `${LABEL[consumer]} doesn't take corporate actions yet. Deploy its latest version first.` };
    }
    return { ok: false, error: `${LABEL[consumer]} answered HTTP ${res.status}. Nothing changed.` };
  } catch {
    return { ok: false, error: `Couldn't reach ${LABEL[consumer]}. Nothing changed. Try again shortly.` };
  }
}
