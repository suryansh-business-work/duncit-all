import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Box, Skeleton, Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { DuncitDashboard, type DashboardWidget } from '@duncit/dashboard';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import ClicksOverTime from '../../short-links-page/detail/ClicksOverTime';
import { presetRange } from '../../analytics-shared/useAnalyticsWindow';
import TopLinksCard from '../TopLinksCard';
import CampaignPerformanceCard from '../CampaignPerformanceCard';
import { MARKETING_DASHBOARD, type MarketingDashboardData } from '../queries';
import { offersApprovals } from '../links';
import { buildKpiWidgets } from './kpiWidgets';
import { buildInsightWidgets } from './insightWidgets';
import { buildBreakdownWidgets } from './breakdownWidgets';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The window the dashboard reads — the server's own default, asked for out loud so the trend covers the same days. */
const DASHBOARD_DAYS = 30;

const header = (subtitle: string, t: Translate) => (
  <PageHeader title={t('shell.nav.dashboard')} subtitle={subtitle} />
);

/** What marketing did, and what it earned. */
export default function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDate, formatDateTime } = useDateFormat();
  const { user } = useUserData();
  const roles = user?.roles;
  const canApprove = useMemo(() => offersApprovals(roles ?? []), [roles]);
  // The last DASHBOARD_DAYS days, today included — read once per visit.
  const variables = useMemo(() => ({ days: DASHBOARD_DAYS, trend: presetRange(DASHBOARD_DAYS, new Date()) }), []);
  const { data, error } = useQuery<MarketingDashboardData>(MARKETING_DASHBOARD, {
    variables,
    fetchPolicy: 'cache-and-network',
  });

  const go = useCallback((path: string) => () => navigate(path), [navigate]);

  const widgets = useMemo<DashboardWidget[]>(() => {
    // One response carries both reads: the board and its trend arrive together.
    if (!data) return [];
    const { marketingDashboard: board, marketingAnalyticsOverview: trend } = data;
    const { links, campaigns } = board;

    return [
      ...buildKpiWidgets({ board, t, go }),
      ...buildInsightWidgets({ board, trend, canApprove, t }),
      {
        id: 'clicks-over-time',
        bare: true,
        // Fixed-height plot in a non-stretching card — h5 leaves a void.
        fitContent: true,
        defaultLayout: { x: 0, y: 16, w: 12, h: 5 },
        minW: 4,
        minH: 4,
        content: <ClicksOverTime daily={links.daily} formatDate={formatDate} days={board.days} />,
      },
      {
        id: 'top-links',
        bare: true,
        fitContent: true,
        defaultLayout: { x: 0, y: 21, w: 6, h: 6 },
        minW: 3,
        // minH floors the measured height — keep it low or empty states pin a void.
        minH: 2,
        content: <TopLinksCard links={links.top} onOpen={(link) => navigate(`/short-links/${link.id}`)} />,
      },
      {
        id: 'campaign-performance',
        bare: true,
        fitContent: true,
        defaultLayout: { x: 6, y: 21, w: 6, h: 6 },
        minW: 3,
        minH: 2,
        content: (
          <CampaignPerformanceCard
            campaigns={campaigns.recent}
            formatDate={formatDateTime}
            onOpen={go('/campaigns/email')}
          />
        ),
      },
      ...buildBreakdownWidgets({ board, t }),
    ];
  }, [data, canApprove, t, go, navigate, formatDate, formatDateTime]);

  if (error) {
    return (
      <Stack spacing={2}>
        {header(t('marketing.dashboard.atAGlance'), t)}
        <Alert severity="error">{parseApiError(error, 'Could not load the dashboard')}</Alert>
      </Stack>
    );
  }

  if (!data) {
    return (
      <Stack spacing={2}>
        {header(t('marketing.dashboard.atAGlance'), t)}
        <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 2 }} />
        <Skeleton variant="rectangular" height={260} sx={{ borderRadius: 2 }} />
      </Stack>
    );
  }

  return (
    <Box>
      <DuncitDashboard
        dashboardId="marketing.overview"
        header={header(t('marketing.dashboard.atAGlanceDays', { vars: { days: data.marketingDashboard.days } }), t)}
        widgets={widgets}
      />
    </Box>
  );
}
