import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { DuncitDashboard } from '@duncit/dashboard';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { appConfig } from '../../config/app-config';
import { ENGAGEMENT_DASHBOARD, type DashboardData } from '../../lib/queries';
import { useEngagementFormat } from '../../lib/format';
import { useRefreshPartners } from '../../lib/useRefreshPartners';
import DashboardHeader from './DashboardHeader';
import { buildEngagementWidgets } from './dashboardWidgets';

/** The console's home: how engaged every partner is, as number tiles and charts the reader can arrange. */
export default function EngagementDashboardPage() {
  const { t } = useTranslation();
  const format = useEngagementFormat();
  const { data, error, refetch } = useQuery<DashboardData>(ENGAGEMENT_DASHBOARD, { fetchPolicy: 'cache-and-network' });
  const reload = useCallback(() => {
    refetch().catch((retryError: unknown) => logs.portal.engagement.warn('EngagementDashboardPage', 'reload', { error: retryError }));
  }, [refetch]);
  const { refresh, refreshing } = useRefreshPartners(reload);
  const dashboard = data?.engagementDashboard;
  const widgets = useMemo(() => (dashboard ? buildEngagementWidgets(dashboard, t, format) : []), [dashboard, t, format]);

  if (!dashboard) {
    return (
      <Stack spacing={3}>
        <DashboardHeader />
        {error ? (
          <Alert
            severity="error"
            data-testid="engagement-dashboard-error"
            action={
              <DuncitButton size="small" onClick={reload} data-testid="engagement-dashboard-retry">
                {t('engagement.retry')}
              </DuncitButton>
            }
          >
            {t('engagement.loadFailed')}
          </Alert>
        ) : (
          <CircularProgress aria-label={t('engagement.dashboard.heading')} sx={{ alignSelf: 'center' }} />
        )}
      </Stack>
    );
  }

  const header = (
    <DashboardHeader
      refreshedAt={dashboard.refreshed_at ? format.dateTime(dashboard.refreshed_at) : ''}
      refreshAction={
        <DuncitButton
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={() => fireAndForget(refresh(), logs.portal.engagement, 'EngagementDashboardPage', 'refresh')}
          disabled={refreshing}
          data-testid="engagement-refresh"
        >
          {refreshing ? t('engagement.refreshing') : t('engagement.refresh')}
        </DuncitButton>
      }
    />
  );
  return (
    <div data-testid="engagement-dashboard">
      <DuncitDashboard dashboardId={`${appConfig.key}.overview`} header={header} widgets={widgets} />
    </div>
  );
}
