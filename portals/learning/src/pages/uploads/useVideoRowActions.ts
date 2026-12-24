import { useCallback } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { saveErrorMessage } from '@duncit/tutorial-form';
import { LEARNING_PORTAL_LOGGER } from '../../lib/learning';
import { DELETE_LEARNING_VIDEO, SET_LEARNING_VIDEOS_STATUS } from './queries';
import type { LearningVideoRow, LearningVideoStatus } from './types';
import { messageOf, UPLOADS_LOG_PAGE } from './uploadRules';

interface Options {
  /** Reloads the table after a change. */
  refetch: () => void;
  /** Clears the ticks after a bulk change. */
  clearSelection: () => void;
}

/**
 * What a row, or the ticked rows, can do besides open the dialog: delete (after
 * a confirm), publish or move back to draft, and the same for many at once. A
 * refusal from the server (a console the manager may not change) is shown as
 * the server wrote it; anything else says what could not be done.
 */
export function useVideoRowActions({ refetch, clearSelection }: Readonly<Options>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();

  /** Returns how many videos changed, or null when the change failed. */
  const setStatus = useCallback(
    async (ids: string[], status: LearningVideoStatus): Promise<number | null> => {
      try {
        const { data } = await client.mutate<{ setLearningVideosStatus: number }>({
          mutation: SET_LEARNING_VIDEOS_STATUS,
          variables: { ids, status },
        });
        return data?.setLearningVideosStatus ?? ids.length;
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'statusChange', { message: messageOf(cause), count: ids.length });
        notifyError(saveErrorMessage(cause, t('learning.uploads.statusFailed')));
        return null;
      }
    },
    [client, t],
  );

  const toggle = useCallback(
    async (row: LearningVideoRow) => {
      const status: LearningVideoStatus = row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
      if ((await setStatus([row.id], status)) === null) return;
      notifySuccess(t(status === 'PUBLISHED' ? 'learning.uploads.published' : 'learning.uploads.unpublished'));
      refetch();
    },
    [refetch, setStatus, t],
  );

  const bulk = useCallback(
    async (rows: readonly LearningVideoRow[], status: LearningVideoStatus) => {
      if (rows.length === 0) return;
      const publish = status === 'PUBLISHED';
      const agreed = await confirm({
        title: t(publish ? 'learning.uploads.bulkPublishTitle' : 'learning.uploads.bulkUnpublishTitle', { count: rows.length }),
        message: t(publish ? 'learning.uploads.bulkPublishBody' : 'learning.uploads.bulkUnpublishBody'),
        confirmLabel: t(publish ? 'learning.uploads.bulkPublish' : 'learning.uploads.bulkUnpublish'),
      });
      if (!agreed) return;
      const changed = await setStatus(
        rows.map((row) => row.id),
        status,
      );
      if (changed === null) return;
      notifySuccess(t('learning.uploads.bulkDone', { count: changed }));
      clearSelection();
      refetch();
    },
    [clearSelection, confirm, refetch, setStatus, t],
  );

  const remove = useCallback(
    async (row: LearningVideoRow) => {
      const agreed = await confirm({
        title: t('learning.uploads.deleteTitle'),
        message: t('learning.uploads.deleteBody', { vars: { title: row.title } }),
        confirmLabel: t('learning.uploads.deleteConfirm'),
        destructive: true,
      });
      if (!agreed) return;
      try {
        await client.mutate({ mutation: DELETE_LEARNING_VIDEO, variables: { tutorial_id: row.id } });
        notifySuccess(t('learning.uploads.deleted'));
        refetch();
      } catch (cause) {
        LEARNING_PORTAL_LOGGER.warn(UPLOADS_LOG_PAGE, 'videoDelete', { message: messageOf(cause) });
        notifyError(saveErrorMessage(cause, t('learning.uploads.deleteFailed')));
      }
    },
    [client, confirm, refetch, t],
  );

  return { toggle, bulk, remove };
}
