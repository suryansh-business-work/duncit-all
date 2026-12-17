import { useCallback, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import { errorCode, toErrorMessage } from '@/utils/errors';
import { useTranslation } from '@/hooks/useTranslation';

import { isPinRefused, needsApproval, POS_LOG } from './posErrors';
import { useOpIds } from './useOpIds';

/** A manager's (or the opening cashier's) id and PIN, checked on the server. */
export interface PosApproval {
  staff_id: string;
  pin: string;
}

/** One write: given its op id (the same on every retry) and the approval when asked for. */
export type PosJob<T> = (opId: string, approval: PosApproval | null) => Promise<T>;

/** The PIN step the server asked for, and who may answer it. */
export interface ApprovalAsk {
  roles: readonly string[];
  error: string | null;
}

interface Pending {
  key: string;
  /** The job and what follows its answer. */
  exec: (opId: string, approval: PosApproval | null) => Promise<void>;
  roles: readonly string[];
}

export interface PosWrite {
  /** The key of the write running now. */
  busy: string | null;
  error: string | null;
  /** Runs a write; `onDone` gets the server's answer, also after a PIN step. Answers whether it is done. */
  run: <T>(
    key: string,
    job: PosJob<T>,
    onDone?: (result: T) => void,
    roles?: readonly string[],
  ) => Promise<boolean>;
  ask: ApprovalAsk | null;
  approve: (approval: PosApproval) => Promise<void>;
  cancelApproval: () => void;
}

const MANAGER = ['MANAGER'] as const;

/** The kind of action only ("cash"), never the rest of its key, which can hold what was rung up. */
const actionName = (key: string) => key.split(':')[0];

/**
 * POS writes: one at a time, each with its client op id (kept until it
 * succeeds, so a retry reuses it), the server's plain sentence when it
 * refuses, and the PIN step when the server asks for approval. Logs carry the
 * error code and the action key only — never a PIN.
 */
export function usePosWrite(where: string): PosWrite {
  const { t } = useTranslation();
  const ops = useOpIds();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<ApprovalAsk | null>(null);
  const pending = useRef<Pending | null>(null);

  const attempt = useCallback(
    async (next: Pending, approval: PosApproval | null): Promise<boolean> => {
      setBusy(next.key);
      setError(null);
      try {
        await next.exec(ops.take(next.key), approval);
        ops.done(next.key);
        pending.current = null;
        setAsk(null);
        return true;
      } catch (failure: unknown) {
        logs.mobileApp.warn(POS_LOG, where, {
          code: errorCode(failure),
          action: actionName(next.key),
        });
        const message = toErrorMessage(failure, t('venueSmartPos.common.failed'));
        if (needsApproval(failure) || (approval && isPinRefused(failure))) {
          pending.current = next;
          setAsk({ roles: next.roles, error: approval ? message : null });
          return false;
        }
        pending.current = null;
        setAsk(null);
        setError(message);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [ops, t, where],
  );

  const run = useCallback(
    <T>(
      key: string,
      job: PosJob<T>,
      onDone?: (result: T) => void,
      roles: readonly string[] = MANAGER,
    ) =>
      attempt(
        {
          key,
          roles,
          exec: async (opId, approval) => {
            const result = await job(opId, approval);
            onDone?.(result);
          },
        },
        null,
      ),
    [attempt],
  );

  const approve = useCallback(
    async (approval: PosApproval) => {
      if (pending.current) await attempt(pending.current, approval);
    },
    [attempt],
  );

  const cancelApproval = useCallback(() => {
    pending.current = null;
    setAsk(null);
  }, []);

  return { busy, error, run, ask, approve, cancelApproval };
}
