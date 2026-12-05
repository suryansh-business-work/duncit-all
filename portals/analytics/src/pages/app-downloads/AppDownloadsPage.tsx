import { Alert, AlertTitle, Button, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import EntityAnalyticsPage from '../entity-analytics/EntityAnalyticsPage';
import { APP_DOWNLOADS_PAGE } from '../entity-analytics/pages';
import type { PeriodState } from '../entity-analytics/period-state';
import { periodRange } from '../app-insights/period-range';
import DownloadSections from './DownloadSections';
import HealthStrip from './HealthStrip';
import PlatformSelect from './PlatformSelect';
import SyncActions from './SyncActions';
import { useDownloadStatus } from './useDownloadStatus';
import { usePlatformParam } from './usePlatformParam';

/**
 * Analytics > App Downloads. The stores' OFFICIAL downloads (Google Play and
 * App Store, each on its own calendar day and with the state of every figure)
 * beside what Duncit observes itself (first opens, registrations, verified
 * phones, active users) — never added together.
 *
 * On top: each store's health and the observed tracking, Sync now and
 * Backfill history. Then the regular Analytics dashboard (period, comparison,
 * KPI tiles, trends, breakdowns), and under it the summary presets, the
 * conversion estimates, the day table (CSV), the breakdowns and the sync log,
 * narrowed by the platform in the URL.
 */
export default function AppDownloadsPage() {
  const { t } = useTranslation();
  const health = useDownloadStatus();
  const { platform, choose } = usePlatformParam();

  const intro = (
    <Stack spacing={2}>
      {health.status && <HealthStrip status={health.status} />}
      {health.error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => health.refetch().catch(() => undefined)}>
              {t('analytics.page.retry')}
            </Button>
          }
        >
          <AlertTitle>{t('analytics.appDownloads.statusFailed')}</AlertTitle>
          {parseApiError(health.error)}
        </Alert>
      )}
    </Stack>
  );

  const footer = (period: PeriodState) => {
    const { from, to } = periodRange(period);
    return <DownloadSections from={from} to={to} platform={platform} />;
  };

  return (
    <EntityAnalyticsPage
      page={APP_DOWNLOADS_PAGE}
      intro={intro}
      actions={
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
          <PlatformSelect value={platform} onChange={choose} />
          <SyncActions disabled={health.syncing || health.loading} />
        </Stack>
      }
      footer={footer}
    />
  );
}
