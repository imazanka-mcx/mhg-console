'use client';

import { useFormState, useFormStatus } from 'react-dom';

import type { CnrFields, InspireOnlyFields } from '../../../corporate/contract.ts';
import { ModalButton, ModalHeader, SECONDARY } from '../modal-button.tsx';
import { TYPE_LABEL } from './labels.ts';
import { savePartnerAction, syncPartnerAction, type PartnerState } from './actions.ts';

const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const PRIMARY = 'rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';


function Pending({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

function Result({ state }: { state: PartnerState }) {
  if (state.error) return <p className="text-sm text-danger-700">{state.error}</p>;
  if (state.warn) return <p className="text-sm text-warning-800">{state.warn}</p>;
  if (state.ok) return <p className="text-sm text-success-700">{state.ok}</p>;
  return null;
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? 'sm:col-span-2' : undefined}>
      <span className={LABEL}>{label}</span>
      {children}
    </label>
  );
}

export type PartnerPrefill = CnrFields & Partial<InspireOnlyFields> & { companyId?: string; adoptInspireId?: string };

/** Add a CNR, edit one, or bring an Inspire-only one into the master list. */
export function PartnerButton({ label, prefill, quiet }: { label: string; prefill?: PartnerPrefill; quiet?: boolean }) {
  const id = prefill?.companyId ? `edit-${prefill.companyId}` : prefill?.adoptInspireId ? `adopt-${prefill.adoptInspireId}` : 'new-partner';
  return (
    <ModalButton label={label} labelledBy={id} quiet={quiet ?? false}>
      {(close) => <PartnerForm id={id} p={prefill} close={close} />}
    </ModalButton>
  );
}

function PartnerForm({ id, p, close }: { id: string; p?: PartnerPrefill | undefined; close: () => void }) {
  const [state, action] = useFormState<PartnerState, FormData>(savePartnerAction, {});
  const editing = !!p?.companyId;
  const a = p?.address;
  const title = editing ? `Edit ${p?.name}` : p?.adoptInspireId ? `Add ${p.name} to the master list` : 'New CNR company';

  return (
    <div className="p-5">
      <ModalHeader id={id} title={title} onClose={close}>
        Saved to the master list in InspiredREV, then to Inspire, where every hotel books against it. Direct bill and
        credit limits stay with each hotel.
      </ModalHeader>
      {state.ok || state.warn ? (
        <div className="mt-4 space-y-4">
          <Result state={state} />
          <button type="button" className={SECONDARY} onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
          {p?.companyId ? <input type="hidden" name="companyId" value={p.companyId} /> : null}
          {p?.adoptInspireId ? <input type="hidden" name="adoptInspireId" value={p.adoptInspireId} /> : null}
          <Field label="Company name">
            <input name="name" required maxLength={120} defaultValue={p?.name} className={INPUT} />
          </Field>
          <Field label="Type">
            <select name="type" defaultValue={p?.type ?? 'corporate'} className={INPUT}>
              {Object.entries(TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Account # / IATA">
            <input name="accountNo" maxLength={40} defaultValue={p?.accountNo} className={`${INPUT} font-mono`} />
          </Field>
          <Field label="Commission % (travel agents; Inspire only)">
            <input
              name="commission"
              inputMode="decimal"
              defaultValue={p?.commissionBps != null ? p.commissionBps / 100 : ''}
              className={INPUT}
            />
          </Field>
          <Field label="Contact name">
            <input name="contactName" maxLength={120} defaultValue={p?.contactName} className={INPUT} />
          </Field>
          <Field label="Contact email">
            <input name="contactEmail" type="email" maxLength={160} defaultValue={p?.contactEmail} className={INPUT} />
          </Field>
          <Field label="Contact phone">
            <input name="contactPhone" maxLength={40} defaultValue={p?.contactPhone} className={INPUT} />
          </Field>
          <Field label="Address (Inspire only)">
            <input name="addressLine" maxLength={200} defaultValue={a?.line} className={INPUT} />
          </Field>
          <Field label="City">
            <input name="city" maxLength={80} defaultValue={a?.city} className={INPUT} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State">
              <input name="state" maxLength={40} defaultValue={a?.state} className={INPUT} />
            </Field>
            <Field label="Postal code">
              <input name="postal" maxLength={20} defaultValue={a?.postal} className={INPUT} />
            </Field>
          </div>
          <Field label="Notes" wide>
            <textarea name="notes" rows={2} maxLength={2000} defaultValue={p?.notes} className={INPUT} />
          </Field>
          {editing ? (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="active" defaultChecked={p?.active ?? true} />
              <span>Active (hotels can book against it)</span>
            </label>
          ) : null}
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className={PRIMARY}>
              <Pending idle={editing ? 'Save everywhere' : 'Add to the master list'} busy="Saving…" />
            </button>
            <button type="button" className={SECONDARY} onClick={close}>
              Cancel
            </button>
          </div>
          <div className="sm:col-span-2">
            <Result state={state} />
          </div>
        </form>
      )}
    </div>
  );
}

/** Write Inspire's row from the master record and link every hotel again. */
export function SyncButton({ companyId }: { companyId: string }) {
  const [state, action] = useFormState<PartnerState, FormData>(syncPartnerAction, {});
  if (state.ok) return <Result state={state} />;
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="companyId" value={companyId} />
      <button type="submit" className="text-xs font-medium text-brand-600 underline-offset-2 hover:underline">
        <Pending idle="Sync to Inspire" busy="Syncing…" />
      </button>
      {state.error ? <p className="max-w-xs whitespace-normal text-xs text-danger-700">{state.error}</p> : null}
    </form>
  );
}
