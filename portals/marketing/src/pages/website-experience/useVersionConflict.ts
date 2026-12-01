import { useCallback } from 'react';
import { notifyError, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

/** Says that somebody else saved in between, and reads the newest version when the person wants it. `losing` is what is on the page and nowhere else. */
export function useVersionConflict() {
  const { t } = useTranslation();
  const confirm = useConfirm();

  return useCallback(
    async (reload: () => unknown, losing = false): Promise<void> => {
      const yes = await confirm({
        title: t('marketing.websiteExperience.version.conflictTitle'),
        message: t(losing ? 'marketing.websiteExperience.version.conflictLosing' : 'marketing.websiteExperience.version.conflictText'),
        confirmLabel: t('marketing.websiteExperience.version.reload'),
        cancelLabel: t('marketing.websiteExperience.version.stay'),
        destructive: losing,
      });
      if (!yes) return;
      try {
        await reload();
      } catch (error) {
        // What is on the page is still the older one.
        notifyError(parseApiError(error));
      }
    },
    [confirm, t],
  );
}
