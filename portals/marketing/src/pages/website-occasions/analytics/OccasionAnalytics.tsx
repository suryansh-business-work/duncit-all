import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import type { WebsiteOccasionAnalytics, WebsiteOccasionFigures } from '@duncit/gql-types';
import { EmptyState } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid, MetricCard } from '../../analytics-shared/AnalyticsLayout';
import BarBreakdownChart from '../../social-accounts-page/analytics/BarBreakdownChart';
import LineTrendChart from '../../social-accounts-page/analytics/LineTrendChart';
import AnalyticsFrame from '../../website-experience/analytics/AnalyticsFrame';
import Breakdown, { type Measure } from '../../website-experience/analytics/Breakdown';
import { CHART_ROWS } from '../../website-experience/analytics/slices';
import { useExperienceWindow } from '../../website-experience/analytics/useExperienceWindow';
import { WEBSITE_OCCASION_ANALYTICS, type OccasionAnalyticsData } from '../queries';

type Figures = WebsiteOccasionFigures;

function useMeasures(): Measure<Figures>[] {
  const { t } = useTranslation();
  return useMemo(
    () => [
      { field: 'eligible_visits', label: t('marketing.websiteOccasions.figure.eligible'), value: (row) => row.eligible_visits, charted: true },
      { field: 'impressions', label: t('marketing.websiteOccasions.figure.impressions'), value: (row) => row.impressions, charted: true },
      { field: 'unique_impressions', label: t('marketing.websiteOccasions.figure.unique'), value: (row) => row.unique_impressions },
      { field: 'interactions', label: t('marketing.websiteOccasions.figure.interactions'), value: (row) => row.interactions, charted: true },
      { field: 'cta_clicks', label: t('marketing.websiteOccasions.figure.ctaClicks'), value: (row) => row.cta_clicks },
      { field: 'dismissals', label: t('marketing.websiteOccasions.figure.dismissals'), value: (row) => row.dismissals },
    ],
    [t],
  );
}

function Totals({ totals }: Readonly<{ totals: Figures }>) {
  const { t, locale } = useTranslation();
  const count = (value: number) => value.toLocaleString(locale);
  return (
    <KpiGrid
      tiles={[
        { key: 'eligible', label: t('marketing.websiteOccasions.figure.eligible'), value: count(totals.eligible_visits), hint: t('marketing.websiteOccasions.figure.eligibleHint') },
        { key: 'impressions', label: t('marketing.websiteOccasions.figure.impressions'), value: count(totals.impressions), hint: t('marketing.websiteOccasions.figure.impressionsHint') },
        { key: 'unique', label: t('marketing.websiteOccasions.figure.unique'), value: count(totals.unique_impressions), hint: t('marketing.websiteOccasions.figure.uniqueHint') },
        { key: 'interactions', label: t('marketing.websiteOccasions.figure.interactions'), value: count(totals.interactions), hint: t('marketing.websiteOccasions.figure.interactionsHint') },
        { key: 'cta', label: t('marketing.websiteOccasions.figure.ctaClicks'), value: count(totals.cta_clicks), hint: t('marketing.websiteOccasions.figure.ctaClicksHint') },
        { key: 'dismissals', label: t('marketing.websiteOccasions.figure.dismissals'), value: count(totals.dismissals), hint: t('marketing.websiteOccasions.figure.dismissalsHint') },
      ]}
    />
  );
}

function ByDay({ days }: Readonly<{ days: readonly Figures[] }>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const title = t('marketing.websiteExperience.analytics.byDay');
  return (
    <MetricCard title={title} help={t('marketing.websiteOccasions.figure.byDayHelp')}>
      <LineTrendChart
        labels={days.map(({ key }) => formatDay(key))}
        series={[
          { label: t('marketing.websiteOccasions.figure.eligible'), values: days.map((day) => day.eligible_visits) },
          { label: t('marketing.websiteOccasions.figure.impressions'), values: days.map((day) => day.impressions) },
          { label: t('marketing.websiteOccasions.figure.interactions'), values: days.map((day) => day.interactions) },
        ]}
        ariaLabel={title}
        testId="occasion-days"
      />
    </MetricCard>
  );
}

/** How long each occasion was showing. */
function Durations({ durations }: Readonly<Pick<WebsiteOccasionAnalytics, 'durations'>>) {
  const { t } = useTranslation();
  const title = t('marketing.websiteOccasions.figure.durations');
  const shown = durations.slice(0, CHART_ROWS);
  return (
    <MetricCard title={title} help={t('marketing.websiteOccasions.figure.durationsHelp')}>
      {shown.length === 0 ? (
        <EmptyState compact title={t('marketing.websiteExperience.analytics.none')} />
      ) : (
        <BarBreakdownChart labels={shown.map(({ name }) => name)} series={[{ label: t('marketing.websiteOccasions.figure.hours'), values: shown.map(({ hours }) => hours) }]} ariaLabel={title} testId="occasion-durations" />
      )}
    </MetricCard>
  );
}

function Body({ analytics, single }: Readonly<{ analytics: WebsiteOccasionAnalytics; single: boolean }>) {
  const { t } = useTranslation();
  const measures = useMeasures();
  const help = t('marketing.websiteOccasions.figure.splitHelp');
  return (
    <Stack spacing={2}>
      <Totals totals={analytics.totals} />
      <ByDay days={analytics.by_day} />
      {!single && <Breakdown id="website-occasions-by-occasion" slice="record" title={t('marketing.websiteOccasions.figure.byOccasion')} help={help} rows={analytics.by_occasion} measures={measures} />}
      <CardGrid>
        <Durations durations={analytics.durations} />
        <Breakdown id="website-occasions-by-site" slice="site" title={t('marketing.websiteExperience.analytics.bySite')} help={help} rows={analytics.by_site} measures={measures} />
        <Breakdown id="website-occasions-by-device" slice="device" title={t('marketing.websiteExperience.analytics.byDevice')} help={help} rows={analytics.by_device} measures={measures} />
        <Breakdown id="website-occasions-by-component" slice="component" title={t('marketing.websiteExperience.analytics.byComponent')} help={help} rows={analytics.by_component} measures={measures} />
      </CardGrid>
    </Stack>
  );
}

const isEmpty = ({ totals, durations }: WebsiteOccasionAnalytics): boolean => totals.eligible_visits + totals.impressions + totals.interactions === 0 && durations.length === 0;

/** What visitors saw and did, of one occasion or of all of them. */
export default function OccasionAnalytics({ id }: Readonly<{ id?: string }>) {
  const window = useExperienceWindow(id);
  const { data, error } = useQuery<OccasionAnalyticsData>(WEBSITE_OCCASION_ANALYTICS, { variables: { input: window.input }, fetchPolicy: 'cache-and-network' });
  const analytics = data?.websiteOccasionAnalytics;
  return (
    <AnalyticsFrame window={window} error={analytics ? undefined : error} ready={Boolean(analytics)} empty={!analytics || isEmpty(analytics)}>
      {analytics && <Body analytics={analytics} single={Boolean(id)} />}
    </AnalyticsFrame>
  );
}
