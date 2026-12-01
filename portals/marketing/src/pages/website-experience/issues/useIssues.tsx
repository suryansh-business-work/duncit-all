import { useCallback } from 'react';
import { Stack, Typography } from '@mui/material';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { BAD_USER_INPUT, errorCode, issuesOf } from '../errors';
import IssueList from './IssueList';

/** Lists what the server wants fixed before visitors see a record, with the way to its editor. False when it refused for another reason. */
export function useIssues() {
  const { t } = useTranslation();
  const confirm = useConfirm();

  return useCallback(
    async (error: unknown, onFix: () => unknown): Promise<boolean> => {
      const issues = issuesOf(error);
      if (errorCode(error) !== BAD_USER_INPUT || issues.length === 0) return false;
      const yes = await confirm({
        title: t('marketing.websiteExperience.issue.title'),
        message: (
          <Stack spacing={1.5}>
            <Typography variant="body2">{t('marketing.websiteExperience.issue.text')}</Typography>
            <IssueList issues={issues} />
          </Stack>
        ),
        confirmLabel: t('marketing.websiteExperience.issue.fix'),
      });
      if (yes) await onFix();
      return true;
    },
    [confirm, t],
  );
}
