import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { DOWNLOAD_LEARNING, saveLink, useTranslation, type DownloadLearningData } from '@duncit/shell';
import { LEARNING_PORTAL_LOGGER } from './learning';

/**
 * Saves a video's stored file. The server is asked first: it checks the person
 * may, counts the download and, for a manager, allows drafts too.
 */
export function useVideoDownload() {
  const client = useApolloClient();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const download = useCallback(
    async (tutorialId: string) => {
      setBusy(true);
      try {
        const { data } = await client.mutate<DownloadLearningData>({ mutation: DOWNLOAD_LEARNING, variables: { tutorial_id: tutorialId } });
        const file = data?.downloadTutorial;
        if (!file) throw new Error('learning-no-file');
        saveLink(file.url, file.file_name);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        LEARNING_PORTAL_LOGGER.warn('LearningDownload', 'download', { message, tutorialId });
        // The server's sentence says why (downloads switched off, no file); the fallback says what failed.
        notifyError(t('learning.video.downloadFailed', { vars: { reason: message } }));
      } finally {
        setBusy(false);
      }
    },
    [client, t],
  );

  return { download, busy };
}
