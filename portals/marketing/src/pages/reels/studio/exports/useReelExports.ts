import { useCallback, useEffect } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { notify, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { CANCEL_REEL_EXPORT, DELETE_REEL_EXPORT, REEL_EXPORTS, REQUEST_REEL_EXPORT, type ReelExportRecord } from '../../export.queries';
import { isActiveExport } from './copy';

/** How often the list is read again while an export is still going. */
const POLL_MS = 5000;
const NONE: ReelExportRecord[] = [];
const REFRESH = { refetchQueries: ['MarketingReelExports'] };

/**
 * One reel's exports and what can be done with them: start a cloud render,
 * cancel one still going, delete one with its file. While any export is still
 * going the list keeps reading itself, so a cloud render's progress and its
 * download link appear without a reload.
 */
export function useReelExports(projectId: string) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ reelExports: ReelExportRecord[] }>(REEL_EXPORTS, {
    variables: { project_id: projectId },
    fetchPolicy: 'cache-and-network',
  });
  const exports = data?.reelExports ?? NONE;
  const active = exports.some((row) => isActiveExport(row.status));
  const [requestMut, requestState] = useMutation(REQUEST_REEL_EXPORT, REFRESH);
  const [cancelMut] = useMutation(CANCEL_REEL_EXPORT, REFRESH);
  const [deleteMut] = useMutation(DELETE_REEL_EXPORT, REFRESH);

  useEffect(() => {
    if (!active) return undefined;
    startPolling(POLL_MS);
    return () => stopPolling();
  }, [active, startPolling, stopPolling]);

  /** Runs one action and says how it went. */
  const run = useCallback(
    async (action: () => Promise<unknown>, doneKey: string) => {
      try {
        await action();
        notifySuccess(t(doneKey));
      } catch (err) {
        notify(parseApiError(err), 'error');
      }
    },
    [t]
  );

  const renderInCloud = useCallback(
    () => run(() => requestMut({ variables: { project_id: projectId } }), 'ai.reels.exports.cloudQueued'),
    [run, requestMut, projectId]
  );

  const cancel = useCallback((row: ReelExportRecord) => run(() => cancelMut({ variables: { id: row.id } }), 'ai.reels.exports.cancelled'), [run, cancelMut]);

  const remove = useCallback(
    async (row: ReelExportRecord) => {
      const ok = await confirm({
        title: t('ai.reels.exports.deleteTitle'),
        message: t('ai.reels.exports.deleteMessage', { vars: { name: row.file_name } }),
        destructive: true,
      });
      if (ok) await run(() => deleteMut({ variables: { id: row.id } }), 'ai.reels.exports.deleted');
    },
    [confirm, run, deleteMut, t]
  );

  return { exports, loading: loading && !data, error, renderInCloud, requesting: requestState.loading, cancel, remove };
}
