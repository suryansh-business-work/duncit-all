import { memo } from 'react';
import { Typography } from '@mui/material';
import { formatDay, useTranslation } from '@duncit/app-settings';
import BarBreakdownChart from '../../social-accounts-page/analytics/BarBreakdownChart';
import LineTrendChart from '../../social-accounts-page/analytics/LineTrendChart';
import { CardGrid, MetricCard } from '../../analytics-shared/AnalyticsLayout';
import { DIMENSION_LABEL, KIND_LABEL } from '../copy';
import type { Dashboard } from '../types';

const SHARE_SHOWN = 10;

const hasValue = (values: readonly (number | null)[]): boolean => values.some((value) => value !== null);

/** What a chart says when nothing has been read for it yet, rather than an empty frame. */
function NothingYet() {
  const { t } = useTranslation();
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {t('marketing.competitors.dashboard.nothingYet')}
    </Typography>
  );
}

/** The business's charts: the scores over time and by dimension, the audiences, and where competitors are read from. */
function DashboardCharts({ dashboard }: Readonly<{ dashboard: Dashboard }>) {
  const { t } = useTranslation();
  const { score_trend: scores, audience_trend: audience, dimensions, source_kinds: kinds } = dashboard;
  const own = t('marketing.competitors.duncit');
  const best = t('marketing.competitors.best');
  const average = t('marketing.competitors.average');
  const trendTitle = t('marketing.competitors.dashboard.scoreTrendTitle');
  const dimensionTitle = t('marketing.competitors.dashboard.dimensionsTitle');
  const audienceTitle = t('marketing.competitors.dashboard.audienceTrendTitle');
  const shareTitle = t('marketing.competitors.dashboard.audienceTitle');
  const kindsTitle = t('marketing.competitors.dashboard.kindsTitle');
  const share = dashboard.audience.slice(0, SHARE_SHOWN);
  // A dimension nobody was measured on has nothing to draw.
  const measured = dimensions.filter((gap) => gap.own !== null || gap.best !== null);

  return (
    <CardGrid>
      <MetricCard title={trendTitle} help={t('marketing.competitors.dashboard.scoreTrendHelp')}>
        {hasValue([...scores.own, ...scores.best]) ? (
          <LineTrendChart
            labels={scores.days.map((day) => formatDay(day))}
            series={[
              { label: own, values: scores.own },
              { label: best, values: scores.best },
              { label: average, values: scores.average },
            ]}
            ariaLabel={trendTitle}
            testId="score-trend"
          />
        ) : (
          <NothingYet />
        )}
      </MetricCard>
      <MetricCard title={dimensionTitle} help={t('marketing.competitors.dashboard.dimensionsHelp')}>
        {measured.length > 0 ? (
          <BarBreakdownChart
            labels={measured.map(({ key }) => t(DIMENSION_LABEL[key]))}
            series={[
              { label: own, values: measured.map((gap) => gap.own) },
              { label: best, values: measured.map((gap) => gap.best) },
              { label: average, values: measured.map((gap) => gap.average) },
            ]}
            ariaLabel={dimensionTitle}
            testId="dimension-chart"
          />
        ) : (
          <NothingYet />
        )}
      </MetricCard>
      <MetricCard title={audienceTitle} help={t('marketing.competitors.dashboard.audienceTrendHelp')}>
        {hasValue([...audience.own, ...audience.competitors]) ? (
          <LineTrendChart
            labels={audience.days.map((day) => formatDay(day))}
            series={[
              { label: own, values: audience.own },
              { label: t('marketing.competitors.allCompetitors'), values: audience.competitors },
            ]}
            ariaLabel={audienceTitle}
            testId="audience-trend"
          />
        ) : (
          <NothingYet />
        )}
      </MetricCard>
      <MetricCard title={shareTitle} help={t('marketing.competitors.dashboard.audienceHelp')}>
        {share.length > 0 ? (
          <BarBreakdownChart
            labels={share.map(({ owner, name }) => (owner === 'OWN' ? own : name))}
            series={[{ label: t('marketing.competitors.metric.followers'), values: share.map(({ followers }) => followers) }]}
            ariaLabel={shareTitle}
            testId="audience-share"
          />
        ) : (
          <NothingYet />
        )}
      </MetricCard>
      <MetricCard title={kindsTitle} help={t('marketing.competitors.dashboard.kindsHelp')}>
        {kinds.length > 0 ? (
          <BarBreakdownChart labels={kinds.map(({ kind }) => t(KIND_LABEL[kind]))} series={[{ label: t('marketing.competitors.accounts'), values: kinds.map(({ count }) => count) }]} ariaLabel={kindsTitle} testId="source-kinds" />
        ) : (
          <NothingYet />
        )}
      </MetricCard>
    </CardGrid>
  );
}

/** Drawn again only for new figures: five charts are too much to redraw each time something else on the page changes. */
export default memo(DashboardCharts);
