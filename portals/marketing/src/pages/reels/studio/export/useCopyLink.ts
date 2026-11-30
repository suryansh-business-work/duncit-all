import { useCallback } from 'react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { copyToClipboard } from '@duncit/utils';

/**
 * Copies an export's download link and says whether it worked. The clipboard
 * refuses on an unfocused page, and a "copied" that never landed would be worse
 * than none, so the failure is said out loud too.
 */
export function useCopyLink() {
  const { t } = useTranslation();
  return useCallback(
    async (url: string) => {
      if (await copyToClipboard(url)) notifySuccess(t('ai.reels.export.linkCopied'));
      else notifyError(t('ai.reels.export.copyFailed'));
    },
    [t]
  );
}
