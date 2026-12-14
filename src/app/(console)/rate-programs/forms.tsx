'use client';

import { useRef, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import type { ProgramKind, ProgramView } from '../../../corporate/contract.ts';
import { ModalButton, ModalHeader, SECONDARY } from '../modal-button.tsx';
import {
  decideWaiverAction,
  keepAlterationAction,
  revokeWaiverAction,
  saveProgramAction,
  type ProgramState,
} from './actions.ts';

const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const PRIMARY = 'rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';

function Pending({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

function Result({ state }: { state: ProgramState }) {
  if (state.error) return <p className="text-sm text-danger-700">{state.error}</p>;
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

/** Write a new program, or edit one, behind a button. */
export function ProgramButton({
  program,
  brands,
  hasBar,
}: {
  program?: ProgramView | undefined;
  brands: { code: string; name: string }[];
  hasBar: boolean;
}) {
  const id = program ? `edit-${program.id}` : 'new-program';
  return (
    <ModalButton label={program ? `Edit ${program.code}` : '+ New program'} labelledBy={id}>
      {(close) => <ProgramForm id={id} program={program} brands={brands} hasBar={hasBar} close={close} />}
    </ModalButton>
  );
}

function ProgramForm({
  id,
  program: p,
  brands,
  hasBar,
  close,
}: {
  id: string;
  program?: ProgramView | undefined;
  brands: { code: string; name: string }[];
  hasBar: boolean;
  close: () => void;
}) {
  const [state, action] = useFormState<ProgramState, FormData>(saveProgramAction, {});
  const [kind, setKind] = useState<ProgramKind>(p?.kind ?? (hasBar ? 'derived' : 'bar'));
  const editing = !!p;
  const d = p?.derivation;

  return (
    <div className="p-5">
      <ModalHeader id={id} title={p ? `Edit ${p.code}` : 'New rate program'} onClose={close}>
        {p
          ? 'Saving re-derives the plan at every enrolled hotel straight away. Booked nights keep their rate. Alterations approved against the old version are flagged for your review.'
          : 'Every hotel in scope is enrolled and starts selling it. A hotel can only opt out or alter it through a waiver you approve.'}
      </ModalHeader>
      {state.ok ? (
        <div className="mt-4 space-y-4">
          <Result state={state} />
          <button type="button" className={SECONDARY} onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
          {p ? <input type="hidden" name="programId" value={p.id} /> : null}
          {p ? (
            <>
              <input type="hidden" name="code" value={p.code} />
              <input type="hidden" name="kind" value={p.kind} />
              <input type="hidden" name="scope" value={p.scope === 'chain' ? 'chain' : p.brandCode ?? ''} />
            </>
          ) : null}
          <Field label="Code">
            <input name="code" required maxLength={20} defaultValue={p?.code} disabled={editing} placeholder="AAA" className={`${INPUT} font-mono uppercase`} />
          </Field>
          <Field label="Name">
            <input name="name" required maxLength={80} defaultValue={p?.name} placeholder="AAA member rate" className={INPUT} />
          </Field>
          <Field label="Applies to">
            <select name="scope" defaultValue={p ? (p.scope === 'chain' ? 'chain' : p.brandCode ?? '') : 'chain'} disabled={editing} className={INPUT}>
              <option value="chain">Every MHG hotel (chain)</option>
              {brands.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name} (brand)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kind">
            <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ProgramKind)} disabled={editing} className={INPUT}>
              <option value="derived">Derived from BAR</option>
              <option value="bar">BAR (chain only)</option>
              <option value="independent">Independent (hotel loads values)</option>
              <option value="package">Package (hotel loads values)</option>
            </select>
          </Field>
          {kind === 'derived' ? (
            <>
              <Field label="Priced as">
                <select name="derivationMode" defaultValue={d?.mode ?? 'percent'} className={INPUT}>
                  <option value="percent">Percent of BAR (basis points)</option>
                  <option value="offset">Offset from BAR (cents)</option>
                </select>
              </Field>
              <Field label="Value (−1000 = 10% or $10.00 off)">
                <input name="derivationValue" type="number" step={1} required defaultValue={d?.value ?? -1000} className={INPUT} />
              </Field>
              <Field label="Floor (cents, optional)">
                <input name="floorCents" type="number" min={0} defaultValue={d?.floorCents ?? ''} className={INPUT} />
              </Field>
              <Field label="Ceiling (cents, optional)">
                <input name="ceilingCents" type="number" min={0} defaultValue={d?.ceilingCents ?? ''} className={INPUT} />
              </Field>
              <Field label="Rounding">
                <select name="rounding" defaultValue={d?.rounding ?? 'none'} className={INPUT}>
                  <option value="none">None</option>
                  <option value="nearest_100">Whole dollars</option>
                  <option value="end_99">Ends .99</option>
                </select>
              </Field>
            </>
          ) : null}
          <Field label="Sell from (optional)">
            <input name="sellStart" type="date" defaultValue={p?.sellStart ?? ''} className={INPUT} />
          </Field>
          <Field label="Sell until (optional)">
            <input name="sellEnd" type="date" defaultValue={p?.sellEnd ?? ''} className={INPUT} />
          </Field>
          <Field label="Status">
            <select name="status" defaultValue={p?.status ?? 'active'} className={INPUT}>
              <option value="active">Active</option>
              <option value="discontinued">Discontinued</option>
            </select>
          </Field>
          <Field label="Display order">
            <input name="displayOrder" type="number" min={0} max={999} defaultValue={p?.displayOrder ?? 100} className={INPUT} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className={PRIMARY}>
              <Pending idle={p ? 'Save and apply everywhere' : 'Create and enroll hotels'} busy="Saving…" />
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

/** Approve or deny one waiver. Denying needs a note, because the hotel reads it. */
export function DecideWaiverForm({ waiverId, programId }: { waiverId: string; programId: string }) {
  const [state, action] = useFormState<ProgramState, FormData>(decideWaiverAction, {});
  const decision = useRef<HTMLInputElement>(null);
  if (state.ok) return <Result state={state} />;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="waiverId" value={waiverId} />
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="decision" ref={decision} defaultValue="approve" />
      <textarea name="note" rows={2} maxLength={2000} placeholder="Note to the hotel (required to deny)" aria-label="Note to the hotel" className={INPUT} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={PRIMARY} onClick={() => decision.current && (decision.current.value = 'approve')}>
          <Pending idle="Approve" busy="Working…" />
        </button>
        <button type="submit" className={SECONDARY} onClick={() => decision.current && (decision.current.value = 'deny')}>
          Deny
        </button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function RevokeButton({ enrollmentId, programId }: { enrollmentId: string; programId: string }) {
  const [state, action] = useFormState<ProgramState, FormData>(revokeWaiverAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <input type="hidden" name="programId" value={programId} />
      <button type="submit" className="text-xs font-medium text-danger-700 underline-offset-2 hover:underline">
        <Pending idle="Revoke waiver" busy="Revoking…" />
      </button>
      {state.error ? <span className="mt-1 block max-w-xs whitespace-normal text-left text-xs text-danger-700">{state.error}</span> : null}
    </form>
  );
}

export function KeepAlterationButton({ enrollmentId, programId }: { enrollmentId: string; programId: string }) {
  const [state, action] = useFormState<ProgramState, FormData>(keepAlterationAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="enrollmentId" value={enrollmentId} />
      <input type="hidden" name="programId" value={programId} />
      <button type="submit" className="text-xs font-medium text-brand-600 underline-offset-2 hover:underline">
        <Pending idle="Keep alteration" busy="Saving…" />
      </button>
      {state.error ? <span className="mt-1 block max-w-xs whitespace-normal text-left text-xs text-danger-700">{state.error}</span> : null}
    </form>
  );
}
