'use client';

import { useFormState, useFormStatus } from 'react-dom';

import { ModalButton, ModalHeader, SECONDARY } from '../modal-button.tsx';
import {
  createKeyAction,
  createWebhookAction,
  type IntegrationState,
} from './actions.ts';

const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const PRIMARY = 'rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';

function Pending({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

/** The one time a key or signing secret is visible. */
function Secret({ state, close }: { state: IntegrationState; close: () => void }) {
  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-success-700">{state.ok}</p>
      <pre className="overflow-x-auto rounded bg-slate-900 p-3 font-mono text-xs text-white">{state.secret}</pre>
      <p className="text-xs text-slate-600">Paste it into the other system now. Once you close this, nobody can see it again, not even here.</p>
      <button type="button" className={SECONDARY} onClick={close}>
        I’ve copied it
      </button>
    </div>
  );
}

export function NewKeyButton({ propertyId }: { propertyId: string }) {
  return (
    <ModalButton label="+ New key" labelledBy="new-key">
      {(close) => <NewKeyForm propertyId={propertyId} close={close} />}
    </ModalButton>
  );
}

function NewKeyForm({ propertyId, close }: { propertyId: string; close: () => void }) {
  const [state, action] = useFormState<IntegrationState, FormData>(createKeyAction, {});
  return (
    <div className="p-5">
      <ModalHeader id="new-key" title="New integration key" onClose={close}>
        A bearer key another system uses to call this hotel’s Inspire, such as InspiredREV or OpsCore.
      </ModalHeader>
      {state.secret ? (
        <Secret state={state} close={close} />
      ) : (
        <form action={action} className="mt-4 space-y-3">
          <input type="hidden" name="propertyId" value={propertyId} />
          <label className="block">
            <span className={LABEL}>Name it after the system that will use it</span>
            <input name="name" required maxLength={60} placeholder="InspiredREV" className={INPUT} />
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" className={PRIMARY}>
              <Pending idle="Make key" busy="Making…" />
            </button>
            <button type="button" className={SECONDARY} onClick={close}>
              Cancel
            </button>
          </div>
          {state.error ? <p className="text-sm text-danger-700">{state.error}</p> : null}
        </form>
      )}
    </div>
  );
}

export function NewWebhookButton({ propertyId }: { propertyId: string }) {
  return (
    <ModalButton label="+ New endpoint" labelledBy="new-webhook">
      {(close) => <NewWebhookForm propertyId={propertyId} close={close} />}
    </ModalButton>
  );
}

function NewWebhookForm({ propertyId, close }: { propertyId: string; close: () => void }) {
  const [state, action] = useFormState<IntegrationState, FormData>(createWebhookAction, {});
  return (
    <div className="p-5">
      <ModalHeader id="new-webhook" title="New webhook endpoint" onClose={close}>
        Inspire posts this hotel’s room events here, signed with a secret you’ll see once.
      </ModalHeader>
      {state.secret ? (
        <Secret state={state} close={close} />
      ) : (
        <form action={action} className="mt-4 space-y-3">
          <input type="hidden" name="propertyId" value={propertyId} />
          <label className="block">
            <span className={LABEL}>Name</span>
            <input name="name" required maxLength={60} placeholder="OpsCore Rooms Board" className={INPUT} />
          </label>
          <label className="block">
            <span className={LABEL}>URL</span>
            <input name="url" type="url" required placeholder="https://…" className={INPUT} />
          </label>
          <label className="block">
            <span className={LABEL}>Events, comma separated (blank = all)</span>
            <input name="events" placeholder="room.status_changed" className={`${INPUT} font-mono`} />
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" className={PRIMARY}>
              <Pending idle="Add endpoint" busy="Adding…" />
            </button>
            <button type="button" className={SECONDARY} onClick={close}>
              Cancel
            </button>
          </div>
          {state.error ? <p className="text-sm text-danger-700">{state.error}</p> : null}
        </form>
      )}
    </div>
  );
}

/** A one-button form for a row action: toggle, redeliver, sweep, roster. */
export function RowAction({
  action,
  fields,
  idle,
  busy,
}: {
  action: (prev: IntegrationState, form: FormData) => Promise<IntegrationState>;
  fields: Record<string, string>;
  idle: string;
  busy: string;
}) {
  const [state, run] = useFormState<IntegrationState, FormData>(action, {});
  return (
    <form action={run} className="inline-flex flex-col items-end gap-1">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className="text-xs font-medium text-brand-600 underline-offset-2 hover:underline">
        <Pending idle={idle} busy={busy} />
      </button>
      {state.error ? <span className="max-w-xs whitespace-normal text-xs text-danger-700">{state.error}</span> : null}
      {state.ok ? <span className="max-w-xs whitespace-normal text-xs text-success-700">{state.ok}</span> : null}
    </form>
  );
}
