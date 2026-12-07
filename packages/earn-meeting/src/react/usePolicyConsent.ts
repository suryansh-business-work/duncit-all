import { useState } from 'react';
import { acceptPolicies, denyPolicies, type PolicyReadMode } from '../policy-reading';
import type { SignupPolicy } from '../operations';

/**
 * The signup policies' consent state, each accepted only after it has been
 * read. Ticking a row opens that policy (`open`); the tick lands when the
 * drawer's Accept is pressed (`accept`). Unticking needs no reading. Accept all
 * opens every policy one under another (`openAll`).
 */
export function usePolicyConsent(policies: readonly SignupPolicy[], value: readonly string[], onChange: (ids: string[]) => void) {
  const [mode, setMode] = useState<PolicyReadMode | null>(null);
  const accepted = new Set(value);
  const close = () => setMode(null);
  const open = (id: string) => setMode({ kind: 'one', id });

  return {
    mode,
    /** Changes whenever the drawer shows something else, so each read starts afresh. */
    drawerKey: mode?.kind === 'one' ? mode.id : 'all',
    isAccepted: (id: string) => accepted.has(id),
    done: policies.filter((policy) => accepted.has(policy.id)).length,
    open,
    openAll: () => setMode({ kind: 'all' }),
    toggle: (id: string, checked: boolean) => {
      if (checked) open(id);
      else onChange(denyPolicies(value, [id]));
    },
    accept: (ids: readonly string[]) => {
      onChange(acceptPolicies(value, ids));
      close();
    },
    deny: (ids: readonly string[]) => {
      onChange(denyPolicies(value, ids));
      close();
    },
    close,
  };
}
