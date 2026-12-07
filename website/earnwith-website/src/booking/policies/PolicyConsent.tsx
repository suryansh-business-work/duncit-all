import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { fill, type BookingCopy, type SignupPolicy, acceptPolicies, denyPolicies, type PolicyReadMode } from '@duncit/earn-meeting';
import { PRIMARY_BUTTON } from '../ui';
import { PolicyDrawer } from './PolicyDrawer';

interface Props {
  policies: readonly SignupPolicy[];
  /** The accepted policy ids (the form's `accepted_policy_ids`). */
  value: readonly string[];
  onChange: (ids: string[]) => void;
  copy: BookingCopy;
}

const ROW = 'flex items-start gap-3 text-sm text-ink';

/**
 * The signup policies, each accepted only after it has been read.
 *
 * Ticking a row opens that policy in the drawer; the tick lands when Accept is
 * pressed at the end of the text. Unticking needs no reading. Accept all, held
 * at the bottom of the list, opens every policy one under another.
 */
export function PolicyConsent({ policies, value, onChange, copy }: Readonly<Props>) {
  const [mode, setMode] = useState<PolicyReadMode | null>(null);
  const accepted = new Set(value);
  const done = policies.filter((policy) => accepted.has(policy.id)).length;
  const close = () => setMode(null);

  return (
    <>
      <p id="policy-open-hint" className="sr-only">
        {copy.policyOpenHint}
      </p>
      {policies.map((policy) => {
        const label = fill(copy.policyLabel, { title: policy.title });
        return (
          <div key={policy.id} className={ROW}>
            <input
              type="checkbox"
              className="mt-0.5 accent-primary-fill"
              aria-label={label}
              aria-describedby="policy-open-hint"
              checked={accepted.has(policy.id)}
              onChange={(e) => (e.target.checked ? setMode({ kind: 'one', id: policy.id }) : onChange(denyPolicies(value, [policy.id])))}
            />
            <button
              type="button"
              className="text-left underline decoration-primary underline-offset-4 hover:text-primary-strong focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => setMode({ kind: 'one', id: policy.id })}
            >
              {label}
            </button>
          </div>
        );
      })}
      {policies.length ? (
        <div className="sticky bottom-0 z-10 -mx-5 flex items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3">
          <p className="text-sm text-ink-soft" aria-live="polite">
            {fill(copy.policyAcceptedCount, { done, total: policies.length })}
          </p>
          <button type="button" className={PRIMARY_BUTTON} onClick={() => setMode({ kind: 'all' })}>
            {copy.policyAcceptAll}
          </button>
        </div>
      ) : null}
      <AnimatePresence>
        {mode ? (
          <PolicyDrawer
            key={mode.kind === 'all' ? 'all' : mode.id}
            mode={mode}
            policies={policies}
            copy={copy}
            onAccept={(ids) => {
              onChange(acceptPolicies(value, ids));
              close();
            }}
            onDeny={(ids) => {
              onChange(denyPolicies(value, ids));
              close();
            }}
            onClose={close}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
