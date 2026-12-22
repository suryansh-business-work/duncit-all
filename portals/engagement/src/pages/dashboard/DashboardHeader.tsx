import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';

interface Props {
  /** When the numbers were last worked out, already formatted; empty before the first refresh. */
  refreshedAt?: string;
  /** The refresh button, when the numbers have loaded. */
  refreshAction?: ReactNode;
}

/** The dashboard's title, how fresh its numbers are, and the way to the partner list. */
export default function DashboardHeader({ refreshedAt, refreshAction }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
      <Box>
        <Typography variant="h5" component="h1">
          {t('engagement.dashboard.heading')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="engagement-refreshed-at">
          {refreshedAt === undefined && t('engagement.dashboard.subtitle')}
          {refreshedAt === '' && t('engagement.notRefreshed')}
          {refreshedAt ? t('engagement.refreshedAt', { vars: { date: refreshedAt } }) : null}
        </Typography>
      </Box>
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
        {refreshAction}
        <DuncitButton component={RouterLink} to="/partners" variant="contained" data-testid="engagement-open-partners">
          {t('engagement.dashboard.openPartners')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
