import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { formatValue } from '../entity-analytics/format';
import StoreHealthCard from './StoreHealthCard';
import type { DownloadIntegrationStatus } from './queries';

/**
 * Both stores' health, then what Duncit sees itself — kept in its own card so
 * first opens are never read as store downloads.
 */
export default function HealthStrip({ status }: Readonly<{ status: DownloadIntegrationStatus }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { observed } = status;
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} data-testid="app-downloads-health">
      {status.stores.map((store) => (
        <StoreHealthCard key={store.platform} store={store} />
      ))}
      <Card variant="outlined" sx={{ flex: 1, minWidth: 0 }} data-testid="app-downloads-observed">
        <CardContent>
          <Stack spacing={1}>
            <Typography variant="subtitle2" component="h2">
              {t('analytics.appDownloads.card.observedTitle')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('analytics.appDownloads.card.installsTracked', { vars: { count: formatValue(observed.installs_tracked, 'COUNT') } })}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {observed.last_first_open_at
                ? t('analytics.appDownloads.card.lastFirstOpen', { vars: { when: formatDateTime(observed.last_first_open_at) } })
                : t('analytics.appDownloads.card.noFirstOpen')}
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
