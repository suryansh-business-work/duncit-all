import { useCallback } from 'react';
import { Stack, Typography } from '@mui/material';
import type { WebsiteExperienceConflict } from '@duncit/gql-types';
import { useConfirm } from '@duncit/dialogs';
import type { Translate } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import { CONFLICTS, conflictsOf, errorCode, isBlocked } from '../errors';
import ConflictList from './ConflictList';

type Conflict = WebsiteExperienceConflict;

function Asked({ text, conflicts }: Readonly<{ text: string; conflicts: readonly Conflict[] }>) {
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2">{text}</Typography>
      <ConflictList conflicts={conflicts} />
    </Stack>
  );
}

/** What is asked when the two can run together, one over the other. */
const mayAccept = (t: Translate, conflicts: readonly Conflict[]) => ({
  title: t('marketing.websiteExperience.conflict.askTitle'),
  message: <Asked text={t('marketing.websiteExperience.conflict.askText')} conflicts={conflicts} />,
  confirmLabel: t('marketing.websiteExperience.conflict.accept'),
  confirmColor: 'warning' as const,
});

/** What is said when they cannot: the only way on is to change it. */
const mustChange = (t: Translate, conflicts: readonly Conflict[]) => ({
  title: t('marketing.websiteExperience.conflict.blockedTitle'),
  message: <Asked text={t('marketing.websiteExperience.conflict.blockedText')} conflicts={conflicts} />,
  confirmLabel: t('marketing.websiteExperience.conflict.change'),
  confirmColor: 'primary' as const,
});

/**
 * Puts something on the websites, and asks first when it would meet something
 * else there: what it meets is listed, and only a person's yes sends it again
 * accepted. Null when it was not sent; what the server refuses for another
 * reason is thrown on.
 */
export function useConflicts() {
  const { t } = useTranslation();
  const confirm = useConfirm();

  return useCallback(
    async <T,>(attempt: (accept: boolean) => Promise<T>, onChange: () => void): Promise<T | null> => {
      try {
        return await attempt(false);
      } catch (error) {
        if (errorCode(error) !== CONFLICTS) throw error;
        const conflicts = conflictsOf(error);
        const blocked = isBlocked(conflicts);
        const yes = await confirm(blocked ? mustChange(t, conflicts) : mayAccept(t, conflicts));
        if (!yes) return null;
        if (!blocked) return attempt(true);
        onChange();
        return null;
      }
    },
    [confirm, t],
  );
}
