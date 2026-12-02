import { useState, type ReactNode } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import UserSearch from '../../product/users/UserSearch';
import { useReasonPrompt } from './useReasonPrompt';

export interface PersonRead {
  userId: string;
  reason: string;
}

interface Props {
  /** Shown above the search: what will be read about the person. */
  intro: string;
  children: (read: PersonRead) => ReactNode;
}

/**
 * A read about one person: pick them, say why (the data-access audit log keeps
 * it), then the read runs. Picking someone else asks again.
 */
export default function PersonGate({ intro, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const [read, setRead] = useState<PersonRead | null>(null);
  const { ask, dialog } = useReasonPrompt();
  const pick = (userId: string) =>
    ask({
      title: t('analytics.clickstream.person.reasonTitle'),
      description: t('analytics.clickstream.person.reasonBody'),
      confirmLabel: t('analytics.clickstream.person.view'),
      onReason: (reason) => setRead({ userId, reason }),
    });
  return (
    <Stack spacing={2} data-testid="clickstream-person-gate">
      <Typography variant="body2" color="text.secondary">
        {intro}
      </Typography>
      <UserSearch onPick={pick} />
      {read && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Chip size="small" label={t('analytics.clickstream.person.viewing', { vars: { id: read.userId } })} onDelete={() => setRead(null)} />
        </Stack>
      )}
      {read && children(read)}
      {dialog}
    </Stack>
  );
}
