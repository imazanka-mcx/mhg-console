'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requirePermission } from '../../../auth/actor.ts';
import { callConsumer } from '../../../corporate/call.ts';
import {
  PARTNER_OPS,
  type CnrFields,
  type CnrSaved,
  type CnrView,
  type Done,
  type InspireCnrSaved,
  type InspireCnrView,
  type InspireOnlyFields,
  type PartnerType,
} from '../../../corporate/contract.ts';

/**
 * CNR partner company actions (docs/01 §3.2).
 *
 * InspiredREV holds the master list; Inspire keeps one global company row per
 * CNR for bookings and A/R. A save goes master first, then Inspire, then links
 * the two at every hotel. Each step is safe to repeat, so when a later step
 * fails the master edit still stands and "Sync to Inspire" finishes the job.
 */

export type PartnerState = { error?: string; ok?: string; warn?: string };

const TYPES: PartnerType[] = ['corporate', 'travel_agent', 'wholesaler_ota', 'group_other'];

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

function revalidate() {
  revalidatePath('/partners');
}

/** Inspire, then the links. Returns the sentence to show, or the step that failed. */
async function pushToInspire(
  actor: { id: string; name: string; email: string },
  revCompanyId: string,
  fields: CnrFields,
  inspireOnly: InspireOnlyFields,
  adoptInspireId: string | null,
): Promise<{ ok: string } | { warn: string }> {
  const upsert = await callConsumer<InspireCnrSaved>('inspire', PARTNER_OPS.inspireUpsert, actor, {
    revCompanyId,
    ...(adoptInspireId ? { inspireCompanyId: adoptInspireId } : {}),
    ...fields,
    ...inspireOnly,
  });
  if (!upsert.ok) return { warn: `Inspire wasn't updated: ${upsert.error} Use “Sync to Inspire” on the row to try again.` };
  const link = await callConsumer<Done>('inspiredrev', PARTNER_OPS.link, actor, {
    companyId: revCompanyId,
    inspireCompanyId: upsert.data.inspireCompanyId,
  });
  if (!link.ok) {
    return { warn: `${upsert.data.message} Linking the hotels failed: ${link.error} Use “Sync to Inspire” to try again.` };
  }
  return { ok: `${upsert.data.message} ${link.data.message}` };
}

export async function savePartnerAction(_prev: PartnerState, form: FormData): Promise<PartnerState> {
  let actor;
  try {
    actor = await requirePermission('partners.manage');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }

  const companyId = text(form, 'companyId');
  const type = text(form, 'type') as PartnerType;
  const fields: CnrFields = {
    name: text(form, 'name'),
    type: TYPES.includes(type) ? type : 'corporate',
    accountNo: text(form, 'accountNo'),
    contactName: text(form, 'contactName'),
    contactEmail: text(form, 'contactEmail'),
    contactPhone: text(form, 'contactPhone'),
    notes: text(form, 'notes'),
    active: companyId ? form.get('active') === 'on' : true,
  };
  const commission = text(form, 'commission');
  const commissionBps = commission === '' ? null : Math.round(Number(commission) * 100);
  if (commissionBps !== null && (!Number.isFinite(commissionBps) || commissionBps < 0 || commissionBps > 10000)) {
    return { error: 'Commission must be between 0 and 100%.' };
  }
  const inspireOnly: InspireOnlyFields = {
    address: { line: text(form, 'addressLine'), city: text(form, 'city'), state: text(form, 'state'), postal: text(form, 'postal') },
    commissionBps,
  };

  // 1. The master list. Its rules (unique name and account number) decide.
  const saved = await callConsumer<CnrSaved>('inspiredrev', PARTNER_OPS.save, actor, {
    ...(companyId ? { companyId } : {}),
    ...fields,
  });
  if (!saved.ok) return { error: saved.error };
  revalidate();

  // 2 and 3. Inspire's global row, then the links at every hotel.
  const adopting = text(form, 'adoptInspireId');
  const pushed = await pushToInspire(actor, saved.data.companyId, fields, inspireOnly, adopting || saved.data.inspireCompanyId);
  revalidate();
  const result: PartnerState =
    'ok' in pushed ? { ok: `${saved.data.message} ${pushed.ok}` } : { warn: `${saved.data.message} ${pushed.warn}` };
  // An adopted row leaves "Only in Inspire", taking its dialog with it, so the
  // answer goes on the page instead.
  if (adopting) redirect(`/partners?${new URLSearchParams(result.ok ? { ok: result.ok } : { warn: result.warn ?? '' })}`);
  return result;
}

/** Finish a save that stopped part way: write Inspire's row from the master
 *  record (keeping Inspire's address and commission) and link every hotel. */
export async function syncPartnerAction(_prev: PartnerState, form: FormData): Promise<PartnerState> {
  let actor;
  try {
    actor = await requirePermission('partners.manage');
  } catch {
    return { error: 'You don’t have permission to do that.' };
  }
  const companyId = text(form, 'companyId');
  const [master, inspire] = await Promise.all([
    callConsumer<CnrView[]>('inspiredrev', PARTNER_OPS.list, actor),
    callConsumer<InspireCnrView[]>('inspire', PARTNER_OPS.inspireList, actor),
  ]);
  if (!master.ok) return { error: master.error };
  if (!inspire.ok) return { error: inspire.error };
  const c = master.data.find((m) => m.id === companyId);
  if (!c) return { error: 'That company isn’t in the master list any more.' };
  const row = inspire.data.find((r) => r.revCompanyId === c.id) ?? inspire.data.find((r) => r.id === c.inspireCompanyId);

  const fields: CnrFields = {
    name: c.name, type: c.type, accountNo: c.accountNo, contactName: c.contactName, contactEmail: c.contactEmail,
    contactPhone: c.contactPhone, notes: c.notes, active: c.active,
  };
  const inspireOnly: InspireOnlyFields = {
    address: row?.address ?? { line: '', city: '', state: '', postal: '' },
    commissionBps: row?.commissionBps ?? null,
  };
  const pushed = await pushToInspire(actor, c.id, fields, inspireOnly, row && !row.revCompanyId ? row.id : null);
  revalidate();
  return 'ok' in pushed ? { ok: pushed.ok } : { error: pushed.warn };
}
