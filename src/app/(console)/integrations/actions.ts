'use server';

import { revalidatePath } from 'next/cache';

import { requirePermission } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ADMIN_OPS, type Done, type SecretOnce } from '../../../corporate/contract.ts';

/**
 * Integration actions (docs/01 §3.2). Keys and webhooks stay in Inspire, which
 * authenticates and signs with them. A new key or signing secret comes back
 * once, is shown once in the form that asked for it, and is never stored here.
 */

export type IntegrationState = { error?: string; ok?: string; secret?: string };

async function run(op: string, args: Record<string, unknown>): Promise<IntegrationState> {
  let actor;
  try {
    actor = await requirePermission('integrations.manage');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const reply = await callConsumer<Done & Partial<SecretOnce>>('inspire', op, actor, args, 60_000);
  if (!reply.ok) return { error: reply.error };
  if (typeof args.propertyId === 'string') revalidatePath(`/portfolio/${args.propertyId}/integrations`);
  return reply.data.secret ? { ok: reply.data.message, secret: reply.data.secret } : { ok: reply.data.message };
}

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

export async function createKeyAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  return run(ADMIN_OPS.createKey, { propertyId: text(form, 'propertyId'), name: text(form, 'name') });
}

export async function toggleKeyAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  return run(ADMIN_OPS.toggleKey, { propertyId: text(form, 'propertyId'), keyId: text(form, 'keyId') });
}

export async function createWebhookAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  const events = text(form, 'events')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
  return run(ADMIN_OPS.createWebhook, { propertyId: text(form, 'propertyId'), name: text(form, 'name'), url: text(form, 'url'), events });
}

export async function toggleWebhookAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  return run(ADMIN_OPS.toggleWebhook, { propertyId: text(form, 'propertyId'), endpointId: text(form, 'endpointId') });
}

export async function redeliverAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  return run(ADMIN_OPS.redeliver, { propertyId: text(form, 'propertyId'), deliveryId: text(form, 'deliveryId') });
}

export async function sweepAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  const state = await run(ADMIN_OPS.sweep, {});
  revalidatePath(`/portfolio/${text(form, 'propertyId')}/integrations`);
  return state;
}

export async function rosterAction(_prev: IntegrationState, form: FormData): Promise<IntegrationState> {
  return run(ADMIN_OPS.rosterToInspire, { propertyId: text(form, 'propertyId') });
}
