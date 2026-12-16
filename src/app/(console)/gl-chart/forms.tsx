'use client';

import { useFormState, useFormStatus } from 'react-dom';

import type { GlAccountView } from '../../../corporate/contract.ts';
import { ModalButton, ModalHeader, SECONDARY } from '../modal-button.tsx';
import { deleteMappingAction, saveAccountAction, saveMappingAction, type GlState } from './actions.ts';
import { GL_ROLES } from './labels.ts';

const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const PRIMARY = 'rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';

function Pending({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

function Result({ state }: { state: GlState }) {
  if (state.error) return <p className="text-sm text-danger-700">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success-700">{state.ok}</p>;
  return null;
}

/** Add a GL account, or edit one, behind a button. */
export function AccountButton({ account }: { account?: GlAccountView }) {
  const id = account ? `gl-${account.id}` : 'gl-new';
  return (
    <ModalButton label={account ? 'Edit' : '+ New account'} labelledBy={id} quiet={!!account}>
      {(close) => <AccountForm id={id} a={account} close={close} />}
    </ModalButton>
  );
}

function AccountForm({ id, a, close }: { id: string; a?: GlAccountView | undefined; close: () => void }) {
  const [state, action] = useFormState<GlState, FormData>(saveAccountAction, {});
  return (
    <div className="p-5">
      <ModalHeader id={id} title={a ? `Edit ${a.code}` : 'New GL account'} onClose={close}>
        A mirror of the accounting system’s account. Every hotel’s nightly journal uses it as soon as you save.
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
          {a ? <input type="hidden" name="id" value={a.id} /> : null}
          <label>
            <span className={LABEL}>Account number</span>
            <input name="code" required maxLength={40} defaultValue={a?.code} className={`${INPUT} font-mono`} />
          </label>
          <label>
            <span className={LABEL}>Name</span>
            <input name="name" required maxLength={120} defaultValue={a?.name} className={INPUT} />
          </label>
          <label>
            <span className={LABEL}>Kind</span>
            <select name="kind" defaultValue={a?.kind ?? 'revenue'} className={INPUT}>
              {['asset', 'liability', 'equity', 'revenue', 'expense'].map((k) => (
                <option key={k} value={k}>
                  {k[0]!.toUpperCase() + k.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={LABEL}>Role in the journal</span>
            <select name="role" defaultValue={a?.role ?? ''} className={INPUT}>
              {GL_ROLES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className={LABEL}>Notes</span>
            <input name="notes" maxLength={300} defaultValue={a?.notes} className={INPUT} />
          </label>
          {a ? (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="active" defaultChecked={a.active} />
              <span>Active (can be mapped)</span>
            </label>
          ) : null}
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className={PRIMARY}>
              <Pending idle={a ? 'Save' : 'Add account'} busy="Saving…" />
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

/** Map a group, subgroup or code to an account, for every hotel without an override. */
export function MappingForm({ accounts }: { accounts: GlAccountView[] }) {
  const [state, action] = useFormState<GlState, FormData>(saveMappingAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label>
        <span className={LABEL}>Scope</span>
        <select name="scope" className={INPUT}>
          <option value="group">Group</option>
          <option value="subgroup">Subgroup</option>
          <option value="code">Transaction code</option>
        </select>
      </label>
      <label>
        <span className={LABEL}>Number</span>
        <input name="targetCode" required inputMode="numeric" placeholder="1000" className={`${INPUT} w-28 font-mono`} />
      </label>
      <label className="min-w-[16rem] flex-1">
        <span className={LABEL}>GL account</span>
        <select name="glAccountId" required className={INPUT}>
          {accounts
            .filter((a) => a.active)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} {a.name}
              </option>
            ))}
        </select>
      </label>
      <button type="submit" className={PRIMARY}>
        <Pending idle="Save mapping" busy="Saving…" />
      </button>
      <div className="w-full">
        <Result state={state} />
      </div>
    </form>
  );
}

export function RemoveMapping({ mappingId }: { mappingId: string }) {
  const [state, action] = useFormState<GlState, FormData>(deleteMappingAction, {});
  return (
    <form action={action} className="inline">
      <input type="hidden" name="mappingId" value={mappingId} />
      <button type="submit" className="text-xs font-medium text-brand-600 underline-offset-2 hover:underline">
        <Pending idle="Remove" busy="Removing…" />
      </button>
      {state.error ? <span className="ml-2 text-xs text-danger-700">{state.error}</span> : null}
    </form>
  );
}
