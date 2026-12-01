import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';

/** The query key a wizard's step is kept under, so a reload or a Back lands on it. */
export const STEP = 'step';

/** Puts a step in the address, which opens it once the steps before it have been passed. */
export function useOpenStep() {
  const [params, setParams] = useSearchParams();
  return useCallback(
    (step: string) => {
      // Opening the one that is open would only be one more Back to press.
      if (params.get(STEP) === step) return;
      const after = new URLSearchParams(params);
      after.set(STEP, step);
      setParams(after);
    },
    [params, setParams],
  );
}

/**
 * Which step is on screen. The address asks for one, and is given it only once
 * the steps before it have been passed on this visit; `open` is how many are
 * from the start.
 */
export function useWizardStep(keys: readonly string[], open: number) {
  const [params] = useSearchParams();
  const openStep = useOpenStep();
  const [reached, setReached] = useState(open - 1);
  const asked = Math.max(0, keys.indexOf(params.get(STEP) ?? ''));
  const index = Math.min(asked, reached);

  const go = useCallback(
    (next: number) => {
      setReached((now) => Math.max(now, next));
      openStep(keys[next]);
    },
    [keys, openStep],
  );

  return { index, reached, go };
}
