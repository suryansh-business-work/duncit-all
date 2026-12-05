import { Card, CardContent, Chip, Link, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { HEALTH_LOOK, PLATFORM_LABEL } from './labels';
import type { DownloadStoreIntegration } from './queries';

const muted = { color: 'text.secondary' } as const;

/**
 * One store at a glance: its health, the newest day it has published (in the
 * store's own zone), how far behind that is, the last and next sync, and —
 * after a failure — the store's own reason, announced as it appears.
 */
export default function StoreHealthCard({ store }: Readonly<{ store: DownloadStoreIntegration }>) {
  const { t } = useTranslation();
  const { formatDateTime, formatDate } = useDateFormat();
  const id = store.platform.toLowerCase();
  const look = HEALTH_LOOK[store.health];
  const published = store.reported_through
    ? t('analytics.appDownloads.card.reportedThrough', { vars: { day: formatDate(store.reported_through), zone: store.report_zone } })
    : t('analytics.appDownloads.card.notPublished');
  const lastSync = store.last_success_at
    ? t('analytics.appDownloads.card.lastSuccess', { vars: { when: formatDateTime(store.last_success_at) } })
    : t('analytics.appDownloads.card.neverSynced');

  return (
    <Card variant="outlined" sx={{ flex: 1, minWidth: 0 }} data-testid={`app-downloads-health-${id}`}>
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="subtitle2" component="h2">
              {t(PLATFORM_LABEL[store.platform])}
            </Typography>
            <Chip size="small" color={look.color} label={t(look.label)} data-testid={`app-downloads-health-chip-${id}`} />
          </Stack>
          <Typography variant="body2" sx={muted}>
            {published}
          </Typography>
          {typeof store.data_age_days === 'number' && (
            <Typography variant="body2" sx={muted}>
              {t('analytics.appDownloads.card.dataAge', { vars: { days: store.data_age_days } })}
            </Typography>
          )}
          <Typography variant="body2" sx={muted}>
            {lastSync}
          </Typography>
          {store.next_sync_at && (
            <Typography variant="body2" sx={muted}>
              {t('analytics.appDownloads.card.nextSync', { vars: { when: formatDateTime(store.next_sync_at) } })}
            </Typography>
          )}
          {!store.configured && store.missing.length > 0 && (
            <Typography variant="body2" sx={muted}>
              {t('analytics.appDownloads.card.missing', { vars: { fields: store.missing.join(', ') } })}
            </Typography>
          )}
          <Typography variant="body2" role="status" sx={{ color: 'error.main', '&:empty': { display: 'none' } }}>
            {store.health === 'FAILING' ? (store.last_error ?? '') : ''}
          </Typography>
          {store.setup_url && store.health !== 'OK' && (
            <Link href={store.setup_url} target="_blank" rel="noopener noreferrer" variant="body2">
              {t('analytics.appDownloads.card.setup')}
            </Link>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
