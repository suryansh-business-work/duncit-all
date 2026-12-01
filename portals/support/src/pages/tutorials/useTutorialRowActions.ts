import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { SET_TUTORIAL_STATUS, TUTORIAL_SHARE_LINK, TUTORIAL_STATS, type TutorialRow } from './queries';
import { saveErrorMessage } from './errors';

/** What a row's menu does besides editing and deleting it. */
export function useTutorialRowActions(refetchRows: () => void) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<TutorialRow | null>(null);
  const [setStatus] = useMutation(SET_TUTORIAL_STATUS, { refetchQueries: [{ query: TUTORIAL_STATS }] });
  const [requestLink] = useMutation<{ shareLink: { url: string } }>(TUTORIAL_SHARE_LINK);

  const togglePublished = useCallback(
    async (row: TutorialRow) => {
      const status = row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
      try {
        await setStatus({ variables: { tutorial_id: row.id, status } });
        notifySuccess(status === 'PUBLISHED' ? t('support.tutorials.published') : t('support.tutorials.unpublished'));
        refetchRows();
      } catch (cause) {
        notifyError(saveErrorMessage(cause, t('support.tutorials.statusFailed')));
      }
    },
    [refetchRows, setStatus, t],
  );

  const copyLink = useCallback(
    async (row: TutorialRow) => {
      if (row.status !== 'PUBLISHED') {
        notifyError(t('support.tutorials.linkNeedsPublish'));
        return;
      }
      try {
        const { data } = await requestLink({ variables: { target: 'TUTORIAL', ref: row.id } });
        if (!data) throw new Error(t('support.tutorials.linkFailed'));
        await navigator.clipboard.writeText(data.shareLink.url);
        notifySuccess(t('support.tutorials.linkCopied'));
      } catch (cause) {
        notifyError(saveErrorMessage(cause, t('support.tutorials.linkFailed')));
      }
    },
    [requestLink, t],
  );

  const openInsights = useCallback(
    (row: TutorialRow) => navigate(`/learnings/insights?learning=${encodeURIComponent(row.id)}`),
    [navigate],
  );

  return { preview, setPreview, togglePublished, copyLink, openInsights };
}
