import { AnimatePresence } from 'motion/react';
import { fill } from '@duncit/earn-meeting';
import { usePolicyConsent, type PolicyConsentProps } from '@duncit/earn-meeting/react';
import { PRIMARY_BUTTON } from '../ui';
import { PolicyDrawer } from './PolicyDrawer';

const ROW = 'flex items-start gap-3 text-sm text-ink';

/**
 * The signup policies, each accepted only after it has been read.
 *
 * Ticking a row opens that policy in the drawer; the tick lands when Accept is
 * pressed at the end of the text. Unticking needs no reading. Accept all, held
 * at the bottom of the list, opens every policy one under another.
 */
export function PolicyConsent({ policies, value, onChange, copy }: Readonly<PolicyConsentProps>) {
  const consent = usePolicyConsent(policies, value, onChange);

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
              checked={consent.isAccepted(policy.id)}
              onChange={(event) => consent.toggle(policy.id, event.target.checked)}
            />
            <button
              type="button"
              className="text-left underline decoration-primary underline-offset-4 hover:text-primary-strong focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => consent.open(policy.id)}
            >
              {label}
            </button>
          </div>
        );
      })}
      {policies.length ? (
        <div className="sticky bottom-0 z-10 -mx-5 flex items-center justify-between gap-3 border-t border-line bg-surface px-5 py-3">
          <p className="text-sm text-ink-soft" aria-live="polite">
            {fill(copy.policyAcceptedCount, { done: consent.done, total: policies.length })}
          </p>
          <button type="button" className={PRIMARY_BUTTON} onClick={consent.openAll}>
            {copy.policyAcceptAll}
          </button>
        </div>
      ) : null}
      <AnimatePresence>
        {consent.mode ? (
          <PolicyDrawer key={consent.drawerKey} mode={consent.mode} policies={policies} copy={copy} onAccept={consent.accept} onDeny={consent.deny} onClose={consent.close} />
        ) : null}
      </AnimatePresence>
    </>
  );
}
