import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { DuncitDashboard, type DashboardWidget } from '@duncit/dashboard';
import { POD_DASHBOARD, WINDOW_OPTIONS, type DashboardPod } from './queries';
import PodDashboardTiles from './PodDashboardTiles';
import PodRatingsCard from './PodRatingsCard';
import PodListCard from './PodListCard';
import PodTrendChart from './PodTrendChart';
import { podInsightWidgets } from './podInsightWidgets';
import { useTranslation } from '@duncit/shell';

/**
 * Pods > Dashboard — how pods are doing, in one screen.
 *
 * The counts at the top are live (so are the at-risk and below-minimum lists);
 * the money, the ratings, the trends and the splits cover
 * the window chosen here, because "collected ₹4L" only means something with a
 * period attached to it.
 *
 * Each section is a widget of the shared dashboard grid, so the arrangement is
 * whatever the person reading it wants. The cards below already carry their own
 * surface and heading, so they render `bare` — the widget adds only the drag
 * grip, not a second frame.
 */
export default function PodsDashboardPage() {
  const { t } = useTranslation();
  const [days, setDays] = useState(30);
  const { data, loading, error } = useQuery<any>(POD_DASHBOARD, {
    variables: { days },
    fetchPolicy: 'cache-and-network',
  });

  const board = data?.podDashboard;

  const widgets = useMemo<DashboardWidget[]>(() => {
    const topRated: DashboardPod[] = board?.top_rated ?? [];
    const needsAttention: DashboardPod[] = board?.needs_attention ?? [];
    const upcoming: DashboardPod[] = board?.upcoming ?? [];
    return [
      {
        id: 'tiles',
        bare: true,
        // Ten tiles wrap with the viewport — a fixed row count cuts them off.
        fitContent: true,
        defaultLayout: { x: 0, y: 0, w: 12, h: 3 },
        minH: 2,
        content: (
          <PodDashboardTiles
            totals={board?.totals ?? null}
            seats={board?.seats ?? null}
            money={board?.money ?? null}
            ratings={board?.ratings ?? null}
            attention={board?.attention ?? null}
            loading={loading}
          />
        ),
      },
      {
        id: 'trend',
        bare: true,
        defaultLayout: { x: 0, y: 3, w: 6, h: 5 },
        minW: 4,
        minH: 4,
        content: <PodTrendChart trend={board?.created_trend ?? []} loading={loading} />,
      },
      {
        id: 'ratings',
        bare: true,
        fitContent: true,
        defaultLayout: { x: 0, y: 14, w: 4, h: 6 },
        minW: 3,
        // minH floors the measured height — keep it low or empty states pin a void.
        minH: 2,
        content: (
          <PodRatingsCard
            aspects={board?.ratings?.aspects ?? []}
            total={board?.ratings?.total ?? 0}
            days={board?.days ?? days}
          />
        ),
      },
      {
        id: 'best-rated',
        bare: true,
        fitContent: true,
        defaultLayout: { x: 4, y: 14, w: 4, h: 6 },
        minW: 3,
        minH: 2,
        content: (
          <PodListCard
            title={t('admin.podsDashboard.bestRated')}
            subtitle={t('admin.podsDashboard.bestRatedHint')}
            pods={topRated}
            emptyText={t('admin.podsDashboard.notRatedYet')}
            showRating
          />
        ),
      },
      {
        id: 'needs-attention',
        bare: true,
        fitContent: true,
        defaultLayout: { x: 8, y: 14, w: 4, h: 6 },
        minW: 3,
        minH: 2,
        content: (
          <PodListCard
            title={t('admin.podsDashboard.needsAttention')}
            subtitle={t('admin.podsDashboard.needsAttentionHint')}
            pods={needsAttention}
            emptyText={t('admin.podsDashboard.nothingBad')}
            showRating
          />
        ),
      },
      {
        id: 'starting-next',
        bare: true,
        fitContent: true,
        defaultLayout: { x: 0, y: 26, w: 12, h: 6 },
        minW: 4,
        minH: 2,
        content: (
          <PodListCard
            title={t('admin.podsDashboard.startingNext')}
            subtitle={t('admin.podsDashboard.upcomingHint')}
            pods={upcoming}
            emptyText={t('admin.podsDashboard.noUpcoming')}
          />
        ),
      },
      ...podInsightWidgets(board, loading, t),
    ];
  }, [board, loading, days, t]);

  return (
    <DuncitDashboard
      dashboardId="admin.pods"
      header={
        <>
          <PageHeader
            title={t('admin.podsDashboard.title')}
            subtitle={t('admin.podsDashboard.subtitle')}
            actions={
              <ToggleButtonGroup
                size="small"
                exclusive
                value={days}
                onChange={(_event, next) => next && setDays(next)}
                aria-label={t('admin.podsDashboard.reportingPeriod')}
              >
                {WINDOW_OPTIONS.map((option) => (
                  <ToggleButton key={option.days} value={option.days} data-testid={`pods-dashboard-period-${option.days}`}>
                    {option.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            }
          />
          {error && <Alert severity="error" data-testid="pods-dashboard-error">{error.message}</Alert>}
        </>
      }
      widgets={widgets}
    />
  );
}
