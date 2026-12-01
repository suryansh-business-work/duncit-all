import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { ADD_AI_LIMIT_EXTRA, RESET_AI_LIMIT, SET_AI_LIMIT, SET_AI_LIMIT_BLOCKED, type Allowance } from '../queries';

export interface LimitValues {
  limit_usd: number | null;
  limit_tokens: number | null;
  unlimited: boolean;
  note: string;
}

export interface ExtraValues {
  amount_usd: number;
  note: string;
}

type Dialog = { kind: 'limit' | 'extra'; row: Allowance } | null;

/**
 * What an admin does to one allowance, the same from the People table, the
 * Apps page and a person's drawer. Switching somebody off and going back to the
 * default ask first; every change says so and reads the page again.
 */
export function useLimitActions(onChanged: () => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [setLimit] = useMutation(SET_AI_LIMIT);
  const [addExtra] = useMutation(ADD_AI_LIMIT_EXTRA);
  const [setBlocked] = useMutation(SET_AI_LIMIT_BLOCKED);
  const [reset] = useMutation(RESET_AI_LIMIT);

  const run = useCallback(
    async (work: () => Promise<unknown>, done: string): Promise<boolean> => {
      try {
        await work();
        notifySuccess(done);
        onChanged();
        return true;
      } catch (error) {
        notifyError(parseApiError(error, t('ai.limits.saveFailed')));
        return false;
      }
    },
    [onChanged, t]
  );

  const saveLimit = useCallback(
    async (row: Allowance, values: LimitValues) => {
      const ok = await run(() => setLimit({ variables: { input: { scope: row.scope, key: row.key, ...values } } }), t('ai.limits.saved'));
      if (ok) setDialog(null);
    },
    [run, setLimit, t]
  );

  const saveExtra = useCallback(
    async (row: Allowance, values: ExtraValues) => {
      const ok = await run(() => addExtra({ variables: { scope: row.scope, key: row.key, ...values } }), t('ai.limits.extraSaved'));
      if (ok) setDialog(null);
    },
    [run, addExtra, t]
  );

  const toggleBlocked = useCallback(
    async (row: Allowance) => {
      const blocked = row.state !== 'BLOCKED';
      const name = row.name || row.key;
      if (blocked) {
        const ok = await confirm({
          title: t('ai.limits.blockTitle', { vars: { name } }),
          message: t('ai.limits.blockMessage'),
          confirmLabel: t('ai.limits.block'),
          destructive: true,
        });
        if (!ok) return;
      }
      await run(
        () => setBlocked({ variables: { scope: row.scope, key: row.key, blocked } }),
        blocked ? t('ai.limits.blocked', { vars: { name } }) : t('ai.limits.unblocked', { vars: { name } })
      );
    },
    [confirm, run, setBlocked, t]
  );

  const resetLimit = useCallback(
    async (row: Allowance) => {
      const name = row.name || row.key;
      const ok = await confirm({
        title: t('ai.limits.resetTitle', { vars: { name } }),
        message: t('ai.limits.resetMessage'),
        confirmLabel: t('ai.limits.reset'),
      });
      if (!ok) return;
      await run(() => reset({ variables: { scope: row.scope, key: row.key } }), t('ai.limits.resetDone', { vars: { name } }));
    },
    [confirm, run, reset, t]
  );

  return {
    dialog,
    openLimit: (row: Allowance) => setDialog({ kind: 'limit', row }),
    openExtra: (row: Allowance) => setDialog({ kind: 'extra', row }),
    closeDialog: () => setDialog(null),
    saveLimit,
    saveExtra,
    toggleBlocked,
    resetLimit,
  };
}

export type LimitActions = ReturnType<typeof useLimitActions>;
