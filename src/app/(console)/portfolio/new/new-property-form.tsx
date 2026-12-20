'use client';

import Link from 'next/link';
import { useFormState, useFormStatus } from 'react-dom';

import { ModalButton, ModalHeader, SECONDARY } from '../../modal-button.tsx';

import {
  issueAction,
  proposeAction,
  type IssueState,
  type ProposeState,
} from './actions.ts';
import { COMMON_TIMEZONES } from '../../../../setup.ts';

const LABEL = 'mb-1 block text-xs font-medium text-slate-600';
const INPUT =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';

function Submit({ children, variant }: { children: React.ReactNode; variant: 'primary' | 'quiet' }) {
  const { pending } = useFormStatus();
  const base = 'rounded px-4 py-2 text-sm font-medium disabled:opacity-50';
  const style =
    variant === 'primary'
      ? 'bg-brand-600 text-white hover:bg-brand-700'
      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
  return (
    <button type="submit" disabled={pending} className={`${base} ${style}`}>
      {pending ? 'Working…' : children}
    </button>
  );
}

function Trace({ steps }: { steps: { rule: string; detail: string }[] }) {
  return (
    <dl className="mt-3 space-y-1">
      {steps.map((s, i) => (
        <div key={`${s.rule}-${i}`} className="flex gap-3 text-xs">
          <dt className="w-10 shrink-0 font-mono font-semibold text-slate-600">{s.rule}</dt>
          <dd className="text-slate-600">{s.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "+ New property" — propose and claim in a dialog, like the other "+ New" buttons. */
export function NewPropertyButton({
  brands,
  canOverride = false,
}: {
  brands: { code: string; name: string }[];
  /** standards.manage — may replace the derived code with one Corporate assigns. */
  canOverride?: boolean;
}) {
  return (
    <ModalButton label="+ New property" labelledBy="new-property-title">
      {(close) => <NewPropertyForm brands={brands} canOverride={canOverride} onClose={close} />}
    </ModalButton>
  );
}

function NewPropertyForm({
  brands,
  canOverride,
  onClose,
}: {
  brands: { code: string; name: string }[];
  canOverride: boolean;
  onClose: () => void;
}) {
  const [proposal, propose] = useFormState<ProposeState, FormData>(proposeAction, { kind: 'idle' });
  const [issue, confirm] = useFormState<IssueState, FormData>(issueAction, { kind: 'idle' });

  const errors = proposal.kind === 'invalid' ? proposal.errors : {};

  if (issue.kind === 'issued') {
    return (
      <div className="p-6">
        <ModalHeader id="new-property-title" title="New property" onClose={onClose} />
        <div className="mt-5 flex items-baseline gap-3">
          <span className="font-mono text-3xl font-semibold tracking-tight text-slate-900">
            {issue.code}
          </span>
          <span className="text-xs text-success-700">claimed</span>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          In the registry now, and on its way to Inspire and InspiredREV on the shell stream.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Done
          </button>
          <Link
            href={`/portfolio/${issue.propertyId}`}
            className="rounded bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Open {issue.code}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-h-[85vh] overflow-y-auto p-6">
      <ModalHeader id="new-property-title" title="New property" onClose={onClose}>
        The code is derived, not typed. You will see it and the rules that produced it before
        anything is claimed.
      </ModalHeader>

      <form action={propose} className="mt-5 space-y-5">
        <div>
          <label className={LABEL} htmlFor="name">
            Property name
          </label>
          <input id="name" name="name" maxLength={120} autoFocus className={INPUT} />
          <p className="mt-1 text-xs text-slate-500">
            Optional — defaults to the brand and city.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className={LABEL} htmlFor="city">
              City
            </label>
            <input id="city" name="city" required maxLength={80} className={INPUT} />
            {errors['city'] ? (
              <p className="mt-1 text-xs text-danger-600">{errors['city']}</p>
            ) : null}
          </div>
          <div>
            <label className={LABEL} htmlFor="state">
              State
            </label>
            <input
              id="state"
              name="state"
              required
              maxLength={2}
              placeholder="IN"
              className={`${INPUT} uppercase`}
            />
            {errors['state'] ? (
              <p className="mt-1 text-xs text-danger-600">{errors['state']}</p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="brandCode">
              Flag
            </label>
            <select id="brandCode" name="brandCode" required className={INPUT}>
              {brands.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              The closed brand table (B1). An unlisted flag gets added there first.
            </p>
          </div>
          <div>
            <label className={LABEL} htmlFor="submarket">
              Submarket
            </label>
            <input id="submarket" name="submarket" maxLength={80} placeholder="East" className={INPUT} />
            <p className="mt-1 text-xs text-slate-500">
              Only used if the market code is already taken (M5).
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="franchisorCode">
              Franchisor code
            </label>
            <input id="franchisorCode" name="franchisorCode" maxLength={20} className={INPUT} />
            <p className="mt-1 text-xs text-slate-500">Cross-reference only, never an identifier.</p>
          </div>
          <div>
            <label className={LABEL} htmlFor="status">
              Status at issue
            </label>
            <select id="status" name="status" defaultValue="pipeline" className={INPUT}>
              <option value="pipeline">pipeline — signed, not open</option>
              <option value="active">active — open</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              A code is issued at LOI, not at opening.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <p className="mb-3 text-xs text-slate-600">
            What Inspire and InspiredREV need to stand the hotel up. These do not affect the code;
            they travel with it on the shell stream, and can be edited later.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={LABEL} htmlFor="timezone">
                Timezone
              </label>
              <select id="timezone" name="timezone" defaultValue="America/New_York" className={INPUT}>
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              {errors['timezone'] ? (
                <p className="mt-1 text-xs text-danger-600">{errors['timezone']}</p>
              ) : null}
            </div>
            <div>
              <label className={LABEL} htmlFor="currency">
                Currency
              </label>
              <input id="currency" name="currency" defaultValue="USD" maxLength={3} className={`${INPUT} uppercase`} />
              {errors['currency'] ? (
                <p className="mt-1 text-xs text-danger-600">{errors['currency']}</p>
              ) : null}
            </div>
            <div>
              <label className={LABEL} htmlFor="expectedOpenDate">
                Expected opening
              </label>
              <input id="expectedOpenDate" name="expectedOpenDate" type="date" className={INPUT} />
              {errors['expectedOpenDate'] ? (
                <p className="mt-1 text-xs text-danger-600">{errors['expectedOpenDate']}</p>
              ) : (
                <p className="mt-1 text-xs text-slate-500">Blank if not yet known.</p>
              )}
            </div>
          </div>
        </div>

        {canOverride ? (
          <div className="border-t border-slate-100 pt-5">
            <p className="mb-3 text-xs text-slate-600">
              Override the proposed code only when the formula can&apos;t give the code you need,
              such as a demo property. Leave it blank to use the derived code. The first three
              letters claim a market code for this city for good, and the override and reason are
              logged.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className={LABEL} htmlFor="codeOverride">
                  Inn code override
                </label>
                <input
                  id="codeOverride"
                  name="codeOverride"
                  maxLength={5}
                  placeholder="XDEMO"
                  autoComplete="off"
                  className={`${INPUT} font-mono uppercase`}
                />
                {errors['codeOverride'] ? (
                  <p className="mt-1 text-xs text-danger-600">{errors['codeOverride']}</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">Five characters, still checked.</p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className={LABEL} htmlFor="overrideReason">
                  Reason
                </label>
                <input
                  id="overrideReason"
                  name="overrideReason"
                  maxLength={200}
                  placeholder="Demo property with fake data"
                  className={INPUT}
                />
                {errors['overrideReason'] ? (
                  <p className="mt-1 text-xs text-danger-600">{errors['overrideReason']}</p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">Required with an override.</p>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-3 pt-1">
          <span className="mr-auto text-xs text-slate-500">Reads the registry. Writes nothing.</span>
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancel
          </button>
          <Submit variant={proposal.kind === 'proposed' ? 'quiet' : 'primary'}>
            {proposal.kind === 'proposed' ? 'Propose again' : 'Propose a code'}
          </Submit>
        </div>
      </form>

      {proposal.kind === 'refused' ? (
        <div className="mt-5 rounded-lg border border-danger-200 bg-danger-50 p-5">
          <p className="text-sm font-medium text-danger-800">
            <span className="font-mono">{proposal.rule}</span> — {proposal.message}
          </p>
          <Trace steps={proposal.trace} />
        </div>
      ) : null}

      {proposal.kind === 'proposed' ? (
        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-5">
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-3xl font-semibold tracking-tight text-slate-900">
              {proposal.code}
            </span>
            <span className="text-xs text-slate-500">nothing has been written yet</span>
          </div>
          {proposal.override ? (
            <p className="mt-2 text-xs text-slate-600">
              Corporate override.{' '}
              {proposal.derived ? (
                <>
                  The formula would have proposed{' '}
                  <span className="font-mono font-semibold">{proposal.derived}</span>.
                </>
              ) : (
                'The formula could not propose a code for these inputs.'
              )}
            </p>
          ) : null}

          <p className="mt-4 text-xs font-medium text-slate-500">
            How it got there
          </p>
          <Trace steps={proposal.trace} />

          <form action={confirm} className="mt-6 border-t border-slate-100 pt-5">
            {/* Replays the same inputs the proposal was derived from — the
                action re-derives rather than trusting the code shown above. */}
            {Object.entries({
              ...proposal.input,
              ...proposal.setup,
              ...(proposal.override
                ? { codeOverride: proposal.override.code, overrideReason: proposal.override.reason }
                : {}),
            }).map(([k, v]) =>
              v === undefined ? null : <input key={k} type="hidden" name={k} value={String(v)} />,
            )}
            <p className="mb-3 text-sm text-slate-600">
              Claiming is permanent. A retired code is never reissued, and this market code binds
              to this place for good.
            </p>
            <Submit variant="primary">Claim {proposal.code}</Submit>
          </form>

          {issue.kind === 'refused' ? (
            <p className="mt-4 text-sm text-danger-700">
              <span className="font-mono">{issue.rule}</span> — {issue.message}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
