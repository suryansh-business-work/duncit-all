import { useCallback, useState } from 'react';
import type { FloorT } from './copy';
import { smartErrorCode, smartErrorMessage } from './errors';
import { useSmartHost } from './host';

export interface SmartAction {
  busy: boolean;
  /** The last failure, in words; '' when the last try went through. */
  error: string;
  /** Runs `work` once at a time; resolves to its answer, or null when it failed. */
  run: <R>(work: () => Promise<R>) => Promise<R | null>;
}

/**
 * One write at a time with its own failure sentence: a button that waits while
 * it runs, and the server's words (or the page's) when it is refused. The
 * failure is logged by where it happened, never with what was typed.
 * `codeKeys` gives the page's own sentence for a refusal code (FORBIDDEN on an
 * owner-only action); pass a module constant so the hook stays stable.
 */
export function useSmartAction(t: FloorT, failedKey: string, where: string, codeKeys?: Readonly<Record<string, string>>): SmartAction {
  const { logger } = useSmartHost();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(
    async <R>(work: () => Promise<R>): Promise<R | null> => {
      setBusy(true);
      setError('');
      let answer: R | null = null;
      try {
        answer = await work();
      } catch (error_) {
        const codeKey = codeKeys?.[smartErrorCode(error_)];
        setError(codeKey ? t(codeKey) : smartErrorMessage(t, error_, failedKey));
        logger.error('venue-smart', where, { error: error_ });
      }
      setBusy(false);
      return answer;
    },
    [t, failedKey, where, logger, codeKeys],
  );
  return { busy, error, run };
}
