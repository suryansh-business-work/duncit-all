import { useCallback, useRef, useState } from 'react';
import { notifyError } from '@duncit/dialogs';
import type { PosApproval } from '../pos.types';
import { useVenueSmartCopy } from './copy';
import { needsApproval, posErrorCode, posErrorMessage } from './errors';
import { useSmartHost } from '../../common/host';
import { useOpIds } from './opIds';

/** One write: given the tap's operation id (and a manager's approval when the server asked), it calls the server. */
export type PosCall<T> = (opId: string, approval?: PosApproval) => Promise<T>;

interface PendingApproval {
  key: string;
  call: PosCall<unknown>;
  resolve: (result: unknown) => void;
}

/**
 * Runs the counter's writes. One at a time (`busy` disables the buttons), each
 * with the operation id of its action — reused when the same action is tried
 * again, so a retry can never make a second bill, payment or refund. When the
 * server asks for a manager's PIN, the write waits on the approval step and is
 * sent again, with the SAME id, once a manager approves; a wrong PIN keeps the
 * step open. A conflict (the bill changed on another screen) calls
 * `onConflict`, so the screen reads the bill again. Failures are logged by their code only — never the input, which
 * can hold a PIN.
 */
export function usePosWrite(onConflict?: () => void) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const ops = useOpIds();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingApproval | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const running = useRef(false);

  /** One try of a write: its answer, the approval step's answer, or null after a refusal it has already said out loud. */
  const attempt = useCallback(
    async <T>(key: string, call: PosCall<T>): Promise<T | null> => {
      try {
        const result = await call(ops.idFor(key));
        ops.done(key);
        return result;
      } catch (error) {
        if (needsApproval(error)) {
          return await new Promise<T | null>((resolve) => {
            setApprovalError(null);
            setPending({ key, call, resolve: resolve as (result: unknown) => void });
          });
        }
        const code = posErrorCode(error);
        logger.warn('venue-smart-pos', key.split(':')[0], { code });
        // Another screen changed the bill first: show it as it is now.
        if (code === 'POS_CONFLICT') onConflict?.();
        notifyError(posErrorMessage(t, error));
        return null;
      }
    },
    [ops, t, onConflict, logger],
  );

  const run = useCallback(
    async <T>(key: string, call: PosCall<T>): Promise<T | null> => {
      if (running.current) return null;
      running.current = true;
      setBusy(true);
      // attempt never throws: a failure is said and handed back as null.
      const result = await attempt(key, call);
      running.current = false;
      setBusy(false);
      return result;
    },
    [attempt],
  );

  const approve = useCallback(
    async (approval: PosApproval) => {
      if (!pending) return;
      try {
        const result = await pending.call(ops.idFor(pending.key), approval);
        ops.done(pending.key);
        setPending(null);
        pending.resolve(result);
      } catch (error) {
        logger.warn('venue-smart-pos', 'approval', { code: posErrorCode(error) });
        setApprovalError(posErrorMessage(t, error));
      }
    },
    [ops, pending, t, logger],
  );

  const cancelApproval = useCallback(() => {
    pending?.resolve(null);
    setPending(null);
  }, [pending]);

  return {
    busy: busy || pending !== null,
    run,
    approval: { open: pending !== null, error: approvalError, onApprove: approve, onCancel: cancelApproval },
  };
}

export type PosWrite = ReturnType<typeof usePosWrite>;
