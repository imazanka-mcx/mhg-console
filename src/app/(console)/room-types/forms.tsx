'use client';

import { useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';

import type { RoomTypeView } from '../../../corporate/contract.ts';
import { ModalButton, ModalHeader, SECONDARY } from '../modal-button.tsx';
import {
  decideRequestAction,
  grandfatherAction,
  saveCodeValueAction,
  saveRoomTypeAction,
  setCodeValueActiveAction,
  type RoomTypeState,
} from './actions.ts';

const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const PRIMARY = 'rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60';

function Pending({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

function Result({ state }: { state: RoomTypeState }) {
  if (state.error) return <p className="text-sm text-danger-700">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success-700">{state.ok}</p>;
  return null;
}

/** Approve or reject one request. Rejecting needs a note, because the hotel reads it. */
export function DecideForm({ requestId, propertyId }: { requestId: string; propertyId: string | null }) {
  const [state, action] = useFormState<RoomTypeState, FormData>(decideRequestAction, {});
  const decision = useRef<HTMLInputElement>(null);
  if (state.ok) return <Result state={state} />;
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="propertyId" value={propertyId ?? ''} />
      <input type="hidden" name="decision" ref={decision} defaultValue="approve" />
      <textarea
        name="note"
        rows={2}
        maxLength={500}
        placeholder="Note to the hotel (required to reject)"
        className={INPUT}
        aria-label="Note to the hotel"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={PRIMARY} onClick={() => decision.current && (decision.current.value = 'approve')}>
          <Pending idle="Approve and apply" busy="Working…" />
        </button>
        <button type="submit" className={SECONDARY} onClick={() => decision.current && (decision.current.value = 'reject')}>
          Reject
        </button>
      </div>
      <Result state={state} />
    </form>
  );
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? 'sm:col-span-2' : undefined}>
      <span className={LABEL}>{label}</span>
      {children}
    </label>
  );
}

/** Onboard a room type (no roomType) or edit one directly, behind a button. */
export function RoomTypeButton({ propertyId, roomType }: { propertyId: string; roomType?: RoomTypeView | undefined }) {
  const id = roomType ? `edit-${roomType.id}` : 'onboard';
  return (
    <ModalButton label={roomType ? 'Edit' : '+ Onboard room type'} labelledBy={id} quiet={!!roomType}>
      {(close) => <RoomTypeForm id={id} propertyId={propertyId} roomType={roomType} close={close} />}
    </ModalButton>
  );
}

function RoomTypeForm({
  id,
  propertyId,
  roomType,
  close,
}: {
  id: string;
  propertyId: string;
  roomType?: RoomTypeView | undefined;
  close: () => void;
}) {
  const [state, action] = useFormState<RoomTypeState, FormData>(saveRoomTypeAction, {});
  const rt = roomType;
  return (
    <div className="p-5">
      <ModalHeader id={id} title={rt ? `Edit ${rt.code}` : 'Onboard a room type'} onClose={close}>
        {rt
          ? 'Goes live in Inspire as soon as you save. Keeping the code needs nothing more; a new code must follow the coding standard.'
          : 'For codes already live in a joining hotel’s systems. A code that doesn’t follow the coding standard is grandfathered.'}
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
          <input type="hidden" name="propertyId" value={propertyId} />
          {rt ? <input type="hidden" name="roomTypeId" value={rt.id} /> : null}
          <Field label="Code">
            <input name="code" required maxLength={6} defaultValue={rt?.code} className={`${INPUT} font-mono uppercase`} />
          </Field>
          <Field label="Name">
            <input name="name" required maxLength={80} defaultValue={rt?.name} className={INPUT} />
          </Field>
          <Field label="Base occupancy">
            <input name="baseOccupancy" type="number" min={1} max={10} defaultValue={rt?.baseOccupancy ?? 2} className={INPUT} />
          </Field>
          <Field label="Max occupancy">
            <input name="maxOccupancy" type="number" min={1} max={12} defaultValue={rt?.maxOccupancy ?? 2} className={INPUT} />
          </Field>
          <Field label="Bed configuration">
            <input name="bedConfig" maxLength={60} defaultValue={rt?.bedConfig} className={INPUT} />
          </Field>
          <Field label="Display order">
            <input name="displayOrder" type="number" min={1} max={999} defaultValue={rt?.displayOrder ?? 500} className={INPUT} />
          </Field>
          <Field label="CRS short (26)">
            <input name="crsShort" maxLength={26} defaultValue={rt?.crsShort} className={INPUT} />
          </Field>
          <Field label="CRS1 (45)">
            <input name="crs1" maxLength={45} defaultValue={rt?.crs1} className={INPUT} />
          </Field>
          <Field label="CRS2 (45)">
            <input name="crs2" maxLength={45} defaultValue={rt?.crs2} className={INPUT} />
          </Field>
          <Field label="CRS3 (45)">
            <input name="crs3" maxLength={45} defaultValue={rt?.crs3} className={INPUT} />
          </Field>
          {rt ? (
            <Field label="Status">
              <select name="status" defaultValue={rt.status} className={INPUT}>
                <option value="active">Active</option>
                <option value="discontinued">Discontinued</option>
              </select>
            </Field>
          ) : null}
          <Field label="Rationale (goes on the hotel’s audit trail)" wide>
            <textarea name="rationale" required rows={2} maxLength={500} className={INPUT} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className={PRIMARY}>
              <Pending idle={rt ? 'Save' : 'Onboard'} busy="Saving…" />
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

export function GrandfatherButton({
  propertyId,
  roomTypeId,
  grandfathered,
}: {
  propertyId: string;
  roomTypeId: string;
  grandfathered: boolean;
}) {
  const [state, action] = useFormState<RoomTypeState, FormData>(grandfatherAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="roomTypeId" value={roomTypeId} />
      <input type="hidden" name="grandfathered" value={grandfathered ? 'false' : 'true'} />
      <button type="submit" className="text-xs text-brand-600 underline-offset-2 hover:underline">
        <Pending idle={grandfathered ? 'Remove exemption' : 'Grandfather'} busy="Saving…" />
      </button>
      {state.error ? (
        <span className="mt-1 block max-w-xs whitespace-normal text-left text-xs text-danger-700">{state.error}</span>
      ) : null}
    </form>
  );
}

/** Add a letter to a position, or change what an existing letter means. */
export function CodeValueForm({ position }: { position: number }) {
  const [state, action] = useFormState<RoomTypeState, FormData>(saveCodeValueAction, {});
  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-2">
      <input type="hidden" name="position" value={position} />
      <input name="letter" required maxLength={1} placeholder="A" aria-label="Letter" className="w-14 rounded border border-slate-300 px-2 py-1.5 text-center font-mono text-sm uppercase" />
      <input name="meaning" required maxLength={120} placeholder="Meaning" aria-label="Meaning" className="w-64 rounded border border-slate-300 px-3 py-1.5 text-sm" />
      <button type="submit" className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
        <Pending idle="Save letter" busy="Saving…" />
      </button>
      {state.error ? <span className="text-xs text-danger-700">{state.error}</span> : null}
      {state.ok ? <span className="text-xs text-success-700">{state.ok}</span> : null}
    </form>
  );
}

export function CodeValueToggle({ position, letter, active }: { position: number; letter: string; active: boolean }) {
  const [state, action] = useFormState<RoomTypeState, FormData>(setCodeValueActiveAction, {});
  return (
    <form action={action} className="inline">
      <input type="hidden" name="position" value={position} />
      <input type="hidden" name="letter" value={letter} />
      <input type="hidden" name="active" value={active ? 'false' : 'true'} />
      <button type="submit" className="text-xs text-slate-500 underline-offset-2 hover:text-brand-600 hover:underline">
        <Pending idle={active ? 'Retire' : 'Reactivate'} busy="…" />
      </button>
      {state.error ? <span className="ml-2 text-xs text-danger-700">{state.error}</span> : null}
    </form>
  );
}
