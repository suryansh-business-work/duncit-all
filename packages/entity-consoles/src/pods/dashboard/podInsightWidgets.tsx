import { Chip, Stack, Typography } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import type { DashboardWidget } from '@duncit/dashboard';
import type { Translate } from '@duncit/shell';
import PodListCard from './PodListCard';
import PodSliceCard from './PodSliceCard';
import PodTrendChart from './PodTrendChart';
import { rupees } from './PodDashboardTiles';
import type { DashboardPod, DashboardSlice } from './queries';

interface Board {
  by_type?: DashboardSlice[];
  by_mode?: DashboardSlice[];
  by_category?: DashboardSlice[];
  revenue_trend?: Array<{ date: string; amount: number }>;
  most_viewed?: DashboardPod[];
  below_minimum?: DashboardPod[];
}

/** "Physical" / "Virtual" in the reader's language; an unknown stored mode as itself. */
const modeLabel = (t: Translate) => (slice: DashboardSlice) =>
  ({ PHYSICAL: t('podForm.podMode.physical'), VIRTUAL: t('podForm.podMode.virtual') })[slice.key] ?? slice.label;

/** NATIVE_PAID -> "NATIVE PAID", the way the Pods list names a type. */
const typeLabel = (slice: DashboardSlice) => slice.label.replaceAll('_', ' ');

const activityLabel = (t: Translate) => (slice: DashboardSlice) =>
  slice.key === 'NONE' ? t('admin.podsDashboard.noActivity') : slice.label;

/**
 * The dashboard's insight panels: what the window's pods took, which ones people
 * open, which upcoming ones are short of people, and how the window splits by
 * activity, ticket type and mode. Declared apart from the page so the page stays
 * a header and a grid.
 */
export function podInsightWidgets(board: Board | undefined, loading: boolean, t: Translate): DashboardWidget[] {
  const card = { bare: true, minW: 3, minH: 2, fitContent: true };
  const slice = (id: string, y: number, x: number, title: string, hint: string, slices: DashboardSlice[] | undefined, labelOf: (s: DashboardSlice) => string): DashboardWidget => ({
    ...card,
    id,
    defaultLayout: { x, y, w: 4, h: 6 },
    content: (
      <PodSliceCard title={title} hint={hint} slices={slices ?? []} labelOf={labelOf} emptyText={t('admin.podsDashboard.noSlices')} testId={`pods-dashboard-${id}`} />
    ),
  });
  return [
    {
      id: 'revenue-trend',
      bare: true,
      defaultLayout: { x: 6, y: 3, w: 6, h: 5 },
      minW: 4,
      minH: 4,
      content: (
        <PodTrendChart
          trend={(board?.revenue_trend ?? []).map((day) => ({ date: day.date, count: day.amount }))}
          loading={loading}
          title={t('admin.podsDashboard.collectedTrend')}
          hint={t('admin.podsDashboard.collectedTrendHint')}
          emptyText={t('admin.podsDashboard.noMoney')}
          formatValue={rupees}
          tone="success"
        />
      ),
    },
    {
      ...card,
      id: 'below-minimum',
      defaultLayout: { x: 0, y: 8, w: 6, h: 6 },
      content: (
        <PodListCard
          title={t('admin.podsDashboard.belowMinimum')}
          subtitle={t('admin.podsDashboard.belowMinimumHint')}
          pods={board?.below_minimum ?? []}
          emptyText={t('admin.podsDashboard.allAboveMinimum')}
          badge={(pod) => (
            <Chip size="small" color="error" variant="outlined" label={t('admin.podsDashboard.bookedOfMin', { vars: { filled: pod.filled, min: pod.min_people } })} />
          )}
        />
      ),
    },
    {
      ...card,
      id: 'most-viewed',
      defaultLayout: { x: 6, y: 8, w: 6, h: 6 },
      content: (
        <PodListCard
          title={t('admin.podsDashboard.mostViewed')}
          subtitle={t('admin.podsDashboard.mostViewedHint')}
          pods={board?.most_viewed ?? []}
          emptyText={t('admin.podsDashboard.noViews')}
          badge={(pod) => (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <VisibilityIcon fontSize="inherit" color="action" />
              <Typography variant="caption">{t('admin.podsDashboard.viewsCount', { vars: { count: pod.views } })}</Typography>
            </Stack>
          )}
        />
      ),
    },
    slice('by-activity', 20, 0, t('admin.podsDashboard.byActivity'), t('admin.podsDashboard.byActivityHint'), board?.by_category, activityLabel(t)),
    slice('by-type', 20, 4, t('admin.podsDashboard.byType'), t('admin.podsDashboard.byTypeHint'), board?.by_type, typeLabel),
    slice('by-mode', 20, 8, t('admin.podsDashboard.byMode'), t('admin.podsDashboard.byModeHint'), board?.by_mode, modeLabel(t)),
  ];
}
