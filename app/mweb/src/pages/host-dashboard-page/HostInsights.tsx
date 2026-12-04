import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import FilterListIcon from '@mui/icons-material/FilterList';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { DuncitIconButton } from '@duncit/buttons';
import { semantic } from '@duncit/auth-tokens';
import InsightChartCard from './InsightChartCard';
import HostInsightsFilterSheet from './HostInsightsFilterSheet';
import StatCard from './StatCard';
import StatusDonut from './StatusDonut';
import { barValueLabel, countAxis, moneyTooltip } from './chart-format';
import SectionHeader from '../../components/SectionHeader';
import { HOST_INSIGHTS } from './queries';
import {
  DEFAULT_HOST_CHART_RANGE,
  allZero,
  buildEarningsBars,
  buildParticipantTrend,
  buildPodsOverTime,
  buildStatusSlices,
  compactAmount,
  hostRangeMeta,
  insightSummaryItems,
  type HostChartRange,
} from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

const ALL_TIME_FROM = '1970-01-01T00:00:00.000Z';
const CHART_HEIGHT = 220;
const BAR_RADIUS = 6;
const INFO = semantic.info;
const MAX_LABELLED_POINTS = 12;
const EMPTY_COUNTS = { upcoming: 0, ongoing: 0, completed: 0, cancelled: 0 };

interface HostPod {
  pod_date_time?: string | null;
  pod_attendees?: unknown[] | null;
  pod_hosts_id?: unknown[] | null;
}

interface Props {
  pods: HostPod[];
  currency: string;
}

/** Host Insights (features 1 + 2) — Partner-Portal-synced KPIs plus four charts:
 * pods created over time (filterable), monthly earnings, status donut and the
 * participant trend. Rendered below the Create-pod row on the Host Dashboard. */
export default function HostInsights({ pods, currency }: Readonly<Props>) {
  const { t } = useTranslation();
  const primary = useTheme().palette.primary.main;
  const [range, setRange] = useState<HostChartRange>(DEFAULT_HOST_CHART_RANGE);
  const [filterOpen, setFilterOpen] = useState(false);
  const now = useMemo(() => new Date().toISOString(), []);
  const { data } = useQuery<any>(HOST_INSIGHTS, {
    variables: { from: ALL_TIME_FROM, to: now, months: 12 },
    fetchPolicy: 'cache-and-network',
  });

  const kpi = data?.partnerDashboard?.host;
  const insights = data?.hostInsights;
  const totalPods = kpi?.number_of_pods ?? 0;
  const hostEarning = kpi?.host_earning ?? 0;

  const overTime = buildPodsOverTime(pods.map((p) => p.pod_date_time), range);
  const participants = buildParticipantTrend(pods);
  const statusSlices = buildStatusSlices(insights?.status_counts ?? EMPTY_COUNTS, semantic, t);
  const earnings = buildEarningsBars(insights?.monthly_earnings ?? []);
  const meta = hostRangeMeta(range, t);

  return (
    <Stack data-testid="host-insights-section" spacing={1.5}>
      <SectionHeader testId="host-insights-section-header" title="Host Insights" />
      <Stack direction="row" spacing={1.5}>
        <StatCard label={t('mweb.common.totalPods')} value={String(totalPods)} size="lg" />
        <StatCard label={t('mweb.common.hostEarnings')} value={`${currency}${hostEarning.toFixed(2)}`} />
      </Stack>

      <InsightChartCard
        title={meta.title}
        info={t('mweb.hostDashboard.insights.infoPods')}
        summary={insightSummaryItems(overTime, 'pods', t)}
        empty={allZero(overTime)}
        action={
          <Tooltip title={t('mweb.common.filter')}>
            <DuncitIconButton
              data-testid="insights-filter-open"
              aria-label={t('mweb.common.filterPodsByMonth')}
              onClick={() => setFilterOpen(true)}
              sx={{ width: 36, height: 36, minHeight: 36, bgcolor: 'action.hover' }}
            >
              <FilterListIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        }
      >
        <LineChart
          height={CHART_HEIGHT}
          xAxis={[{ scaleType: 'point', data: overTime.map((d) => d.label) }]}
          yAxis={countAxis(overTime)}
          series={[
            { data: overTime.map((d) => d.value), color: primary, area: true, showMark: true },
          ]}
          hideLegend
        />
      </InsightChartCard>

      <InsightChartCard
        title={t('mweb.common.monthlyHostEarnings')}
        info={t('mweb.hostDashboard.insights.infoEarnings')}
        summary={insightSummaryItems(earnings, 'earnings', t, currency)}
        empty={allZero(earnings)}
      >
        <BarChart
          height={CHART_HEIGHT}
          borderRadius={BAR_RADIUS}
          xAxis={[{ scaleType: 'band', data: earnings.map((d) => d.label) }]}
          yAxis={[{ min: 0, valueFormatter: compactAmount }]}
          series={[
            {
              data: earnings.map((d) => d.value),
              color: primary,
              valueFormatter: moneyTooltip(currency),
              barLabel: barValueLabel,
              barLabelPlacement: 'outside',
            },
          ]}
          hideLegend
        />
      </InsightChartCard>

      <InsightChartCard
        title={t('mweb.common.podStatusDistribution')}
        info={t('mweb.hostDashboard.insights.infoStatus')}
        empty={allZero(statusSlices)}
      >
        <StatusDonut slices={statusSlices} />
      </InsightChartCard>

      <InsightChartCard
        title={t('mweb.common.participantTrend')}
        info={t('mweb.hostDashboard.insights.infoParticipants')}
        summary={insightSummaryItems(participants, 'guests', t)}
        empty={allZero(participants)}
      >
        <LineChart
          height={CHART_HEIGHT}
          xAxis={[{ scaleType: 'point', data: participants.map((d) => d.label) }]}
          yAxis={countAxis(participants)}
          series={[
            {
              data: participants.map((d) => d.value),
              color: INFO,
              area: true,
              showMark: participants.length <= MAX_LABELLED_POINTS,
            },
          ]}
          hideLegend
        />
      </InsightChartCard>

      <HostInsightsFilterSheet
        open={filterOpen}
        initial={range}
        hasPods={pods.length > 0}
        onApply={(next) => {
          setRange(next);
          setFilterOpen(false);
        }}
        onClose={() => setFilterOpen(false)}
      />
    </Stack>
  );
}
