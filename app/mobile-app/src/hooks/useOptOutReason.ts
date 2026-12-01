import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';
import type { OptOutReason } from '@duncit/utils';

type Step = 'hidden' | 'asking' | 'thanked';

/**
 * Why somebody just opted out, asked once their choice is already saved.
 * RN twin of mWeb's components/opt-out-reason/useOptOutReason. Skipping it, or
 * an answer that fails to save, changes nothing about what they receive.
 */
export function useOptOutReason(save: (reason: OptOutReason) => Promise<unknown>) {
  const [step, setStep] = useState<Step>('hidden');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  /** A saved change: an opt-out asks, an opt-in takes the question away. */
  const afterSave = useCallback((enabled: boolean) => {
    setFailed(false);
    setStep(enabled ? 'hidden' : 'asking');
  }, []);

  const skip = useCallback(() => setStep('hidden'), []);

  const pick = useCallback(
    async (reason: OptOutReason) => {
      setBusy(true);
      setFailed(false);
      try {
        await save(reason);
        setStep('thanked');
      } catch (error) {
        setFailed(true);
        logs.mobileApp.error('useOptOutReason', 'save', { error, reason });
      } finally {
        setBusy(false);
      }
    },
    [save],
  );

  return { step, busy, failed, afterSave, skip, pick };
}

export type OptOutReasonState = ReturnType<typeof useOptOutReason>;
