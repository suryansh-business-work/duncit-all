import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { saveErrorMessage, useTutorialTranslation } from '@duncit/tutorial-form';
import { DELETE_APP_TUTORIAL, SET_APP_TUTORIAL_STATUS, type AppTutorialRow } from '../queries';

/** A Learning video row's own actions: put it out or take it back, and delete it after a yes. */
export function useAppVideoActions(onChanged: () => void) {
  const { t } = useTutorialTranslation();
  const confirm = useConfirm();
  const [setStatus] = useMutation(SET_APP_TUTORIAL_STATUS);
  const [deleteTutorial] = useMutation(DELETE_APP_TUTORIAL);

  const toggle = useCallback(
    async (row: AppTutorialRow) => {
      const publish = row.status !== 'PUBLISHED';
      try {
        await setStatus({ variables: { tutorial_id: row.id, status: publish ? 'PUBLISHED' : 'DRAFT' } });
        notifySuccess(t(publish ? 'support.tutorials.published' : 'support.tutorials.unpublished'));
        onChanged();
      } catch (error) {
        notifyError(saveErrorMessage(error, t('support.tutorials.statusFailed')));
      }
    },
    [onChanged, setStatus, t],
  );

  const remove = useCallback(
    async (row: AppTutorialRow) => {
      const yes = await confirm({
        title: t('support.tutorials.deleteTitle'),
        message: t('support.tutorials.deleteBody'),
        confirmLabel: t('shell.common.delete'),
        destructive: true,
      });
      if (!yes) return;
      await deleteTutorial({ variables: { tutorial_id: row.id } }).then(
        () => {
          notifySuccess(t('support.tutorials.deleted'));
          onChanged();
        },
        (error: unknown) => notifyError(saveErrorMessage(error, t('support.tutorials.deleteFailed'))),
      );
    },
    [confirm, deleteTutorial, onChanged, t],
  );

  return { toggle, remove };
}
