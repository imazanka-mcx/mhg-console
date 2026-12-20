'use client';

import { useFormState, useFormStatus } from 'react-dom';

import type { StandUpOverview } from '../../../corporate/contract.ts';
import { ModalButton, ModalHeader, SECONDARY } from '../modal-button.tsx';
import { catchUpInspireAction, standUpAction, type StandUpState } from './actions.ts';

const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const PRIMARY = 'rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';

const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'];

function Pending({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

type Hotel = StandUpOverview['awaiting'][number];

/** Build a registry hotel, or (with no hotel) a house outside the MHG flags. */
export function StandUpButton({ hotel, today }: { hotel?: Hotel; today: string }) {
  const id = hotel ? `build-${hotel.propertyId}` : 'build-other';
  return (
    <ModalButton label={hotel ? 'Stand up' : '+ House outside the MHG flags'} labelledBy={id} quiet={!!hotel}>
      {(close) => <StandUpForm id={id} hotel={hotel} today={today} close={close} />}
    </ModalButton>
  );
}

function StandUpForm({ id, hotel, today, close }: { id: string; hotel?: Hotel | undefined; today: string; close: () => void }) {
  const [state, action] = useFormState<StandUpState, FormData>(standUpAction, {});
  return (
    <div className="p-5">
      <ModalHeader id={id} title={hotel ? `Stand up ${hotel.innCode} ${hotel.name}` : 'Stand up a house outside the MHG flags'} onClose={close}>
        {hotel
          ? `Builds its PMS in Inspire: the property, its tax rules and, if you want, a starter pack. Name, brand, ${hotel.timezone} and ${hotel.currency} come from the registry.`
          : 'A hotel that will never get an MHG inn code. MHG codes are stood up from the list instead.'}
      </ModalHeader>
      {state.ok ? (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-success-700">{state.ok}</p>
          <button type="button" className={SECONDARY} onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
          {hotel ? (
            <input type="hidden" name="propertyId" value={hotel.propertyId} />
          ) : (
            <>
              <label>
                <span className={LABEL}>Name</span>
                <input name="name" required minLength={2} maxLength={120} className={INPUT} />
              </label>
              <label>
                <span className={LABEL}>Code</span>
                <input name="code" required maxLength={20} className={`${INPUT} font-mono uppercase`} />
              </label>
              <label>
                <span className={LABEL}>Time zone</span>
                <select name="timezone" defaultValue="America/New_York" className={INPUT}>
                  {ZONES.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className={LABEL}>Currency</span>
                <input name="currency" required defaultValue="USD" maxLength={3} className={`${INPUT} uppercase`} />
              </label>
            </>
          )}
          <label>
            <span className={LABEL}>First business date</span>
            <input name="businessDate" type="date" required defaultValue={today} className={INPUT} />
          </label>
          <label>
            <span className={LABEL}>Street address</span>
            <input name="addressLine" maxLength={200} className={INPUT} />
          </label>
          <label>
            <span className={LABEL}>City</span>
            <input name="city" maxLength={80} defaultValue={hotel?.city} className={INPUT} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={LABEL}>State</span>
              <input name="state" maxLength={40} defaultValue={hotel?.state} className={INPUT} />
            </label>
            <label>
              <span className={LABEL}>Postal code</span>
              <input name="postal" maxLength={20} className={INPUT} />
            </label>
          </div>
          <label>
            <span className={LABEL}>Country</span>
            <input name="country" maxLength={60} defaultValue="USA" className={INPUT} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className={LABEL}>Occupancy tax %</span>
              <input name="occupancyTax" defaultValue="8" inputMode="decimal" className={INPUT} />
            </label>
            <label>
              <span className={LABEL}>State tax %</span>
              <input name="stateTax" defaultValue="7" inputMode="decimal" className={INPUT} />
            </label>
          </div>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="starterPack" defaultChecked className="mt-1" />
            <span>Add the starter pack (common items and charges), so the desk can post on day one.</span>
          </label>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className={PRIMARY}>
              <Pending idle="Stand up in Inspire" busy="Building…" />
            </button>
            <button type="button" className={SECONDARY} onClick={close}>
              Cancel
            </button>
          </div>
          {state.error ? <p className="text-sm text-danger-700 sm:col-span-2">{state.error}</p> : null}
        </form>
      )}
    </div>
  );
}

/** Push the registry's pending changes down to Inspire now. */
export function CatchUpInspire() {
  const [state, action] = useFormState<StandUpState, FormData>(catchUpInspireAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button type="submit" className={PRIMARY}>
        <Pending idle="Send to Inspire now" busy="Sending…" />
      </button>
      {state.error ? <span className="text-sm text-danger-700">{state.error}</span> : null}
      {state.ok ? <span className="text-sm text-success-700">{state.ok}</span> : null}
    </form>
  );
}
