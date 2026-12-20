'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requirePermission } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import { ADMIN_OPS, type Done, type StandUpInput } from '../../../corporate/contract.ts';
import { deliver } from '../../../shell/publish.ts';

/**
 * Stand-up (docs/01 §3.2). Inspire builds the hotel's PMS in one transaction:
 * property, tax rules, starter pack. A registry hotel's name, code, brand,
 * timezone and currency come from the registry, never from this form.
 */

export type StandUpState = { error?: string; ok?: string };

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

export async function standUpAction(_prev: StandUpState, form: FormData): Promise<StandUpState> {
  let actor;
  try {
    actor = await requirePermission('property.standup');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const propertyId = text(form, 'propertyId');
  const input: StandUpInput = {
    ...(propertyId
      ? { propertyId }
      : { name: text(form, 'name'), code: text(form, 'code'), timezone: text(form, 'timezone'), currency: text(form, 'currency') }),
    businessDate: text(form, 'businessDate'),
    address: {
      line: text(form, 'addressLine'),
      city: text(form, 'city'),
      state: text(form, 'state'),
      postal: text(form, 'postal'),
      country: text(form, 'country'),
    },
    occupancyTax: text(form, 'occupancyTax'),
    stateTax: text(form, 'stateTax'),
    starterPack: form.get('starterPack') === 'on',
  };
  const reply = await callConsumer<Done>('inspire', ADMIN_OPS.standUp, actor, { ...input }, 60_000);
  if (!reply.ok) return { error: reply.error };
  revalidatePath('/stand-up');
  // A built hotel leaves the waiting list, taking its dialog with it, so the
  // answer goes on the page.
  redirect(`/stand-up?${new URLSearchParams({ ok: reply.data.message })}`);
}

/**
 * A hotel only waits here once its shell has reached Inspire. When the push
 * at issue time failed (Inspire asleep or down), this sends it now instead of
 * leaving it for the daily cron.
 */
export async function catchUpInspireAction(_prev: StandUpState, _form: FormData): Promise<StandUpState> {
  try {
    await requirePermission('property.standup');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const r = await deliver('inspire').catch((err: unknown) => ({
    ok: false as const,
    error: err instanceof Error ? err.message : String(err),
  }));
  if (!r.ok) return { error: `Inspire still isn’t taking the update: ${r.error ?? 'unknown error'}` };
  revalidatePath('/stand-up');
  return { ok: 'Inspire is up to date.' };
}
