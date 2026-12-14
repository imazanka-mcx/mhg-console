'use server';

import { revalidatePath } from 'next/cache';

import { requirePermission } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { PROGRAM_OPS, type Done, type ProgramInput } from '../../../corporate/contract.ts';

/**
 * Rate program actions (docs/01 §3.2).
 *
 * Programs and waivers are InspiredREV's records; it validates, writes, and
 * re-derives the plan at every enrolled hotel. These only collect the form and
 * show InspiredREV's answer.
 */

export type ProgramState = { error?: string; ok?: string };

async function run(op: string, args: Record<string, unknown>, paths: string[]): Promise<ProgramState> {
  let actor;
  try {
    actor = await requirePermission('programs.manage');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const reply = await callConsumer<Done>('inspiredrev', op, actor, args, 60_000);
  if (!reply.ok) return { error: reply.error };
  for (const p of paths) revalidatePath(p);
  return { ok: reply.data.message };
}

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

function cents(form: FormData, key: string): number | null {
  const v = text(form, key);
  return v === '' ? null : Number(v);
}

export async function saveProgramAction(_prev: ProgramState, form: FormData): Promise<ProgramState> {
  const programId = text(form, 'programId');
  const kind = text(form, 'kind') as ProgramInput['kind'];
  const scopeValue = text(form, 'scope');
  const input: ProgramInput = {
    ...(programId ? { programId } : {}),
    code: text(form, 'code'),
    name: text(form, 'name'),
    scope: scopeValue === 'chain' ? 'chain' : 'brand',
    brandCode: scopeValue === 'chain' ? null : scopeValue,
    kind,
    status: text(form, 'status') === 'discontinued' ? 'discontinued' : 'active',
    derivation:
      kind === 'derived'
        ? {
            mode: text(form, 'derivationMode') === 'offset' ? 'offset' : 'percent',
            value: Number(text(form, 'derivationValue')),
            floorCents: cents(form, 'floorCents'),
            ceilingCents: cents(form, 'ceilingCents'),
            rounding: (['nearest_100', 'end_99'].includes(text(form, 'rounding')) ? text(form, 'rounding') : 'none') as 'none',
          }
        : null,
    sellStart: text(form, 'sellStart') || null,
    sellEnd: text(form, 'sellEnd') || null,
    displayOrder: Number(text(form, 'displayOrder') || '100'),
  };
  return run(PROGRAM_OPS.save, { ...input }, ['/rate-programs', ...(programId ? [`/rate-programs/${programId}`] : [])]);
}

export async function decideWaiverAction(_prev: ProgramState, form: FormData): Promise<ProgramState> {
  return run(
    PROGRAM_OPS.decide,
    { waiverId: text(form, 'waiverId'), decision: text(form, 'decision'), note: text(form, 'note') },
    ['/rate-programs', `/rate-programs/${text(form, 'programId')}`],
  );
}

export async function revokeWaiverAction(_prev: ProgramState, form: FormData): Promise<ProgramState> {
  return run(
    PROGRAM_OPS.revoke,
    { enrollmentId: text(form, 'enrollmentId'), note: text(form, 'note') },
    ['/rate-programs', `/rate-programs/${text(form, 'programId')}`],
  );
}

export async function keepAlterationAction(_prev: ProgramState, form: FormData): Promise<ProgramState> {
  return run(PROGRAM_OPS.keep, { enrollmentId: text(form, 'enrollmentId') }, [`/rate-programs/${text(form, 'programId')}`]);
}
