'use server';

import { revalidatePath } from 'next/cache';

import { requirePermission } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ADMIN_OPS, type Done, type GlAccountInput, type GlKind, type GlRole } from '../../../corporate/contract.ts';

/**
 * GL chart actions (docs/01 §3.2). The chart and org-wide mappings stay in
 * Inspire, where the night audit journals through them; these collect the form
 * and show Inspire's answer.
 */

export type GlState = { error?: string; ok?: string };

async function run(op: string, args: Record<string, unknown>): Promise<GlState> {
  let actor;
  try {
    actor = await requirePermission('gl.manage');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const reply = await callConsumer<Done>('inspire', op, actor, args);
  if (!reply.ok) return { error: reply.error };
  revalidatePath('/gl-chart');
  return { ok: reply.data.message };
}

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

export async function saveAccountAction(_prev: GlState, form: FormData): Promise<GlState> {
  const id = text(form, 'id');
  const input: GlAccountInput = {
    ...(id ? { id } : {}),
    code: text(form, 'code'),
    name: text(form, 'name'),
    kind: text(form, 'kind') as GlKind,
    role: (text(form, 'role') || null) as GlRole | null,
    notes: text(form, 'notes'),
    active: id ? form.get('active') === 'on' : true,
  };
  return run(ADMIN_OPS.glSaveAccount, { ...input });
}

export async function saveMappingAction(_prev: GlState, form: FormData): Promise<GlState> {
  return run(ADMIN_OPS.glSaveMapping, {
    scope: text(form, 'scope'),
    targetCode: Number(text(form, 'targetCode')),
    glAccountId: text(form, 'glAccountId'),
  });
}

export async function deleteMappingAction(_prev: GlState, form: FormData): Promise<GlState> {
  return run(ADMIN_OPS.glDeleteMapping, { mappingId: text(form, 'mappingId') });
}
