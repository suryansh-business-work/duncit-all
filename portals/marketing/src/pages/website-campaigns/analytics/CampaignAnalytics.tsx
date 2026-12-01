import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import type { WebsiteCampaignAnalytics, WebsiteCampaignFigures } from '@duncit/gql-types';
import { EM_DASH } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid, MetricCard } from '../../analytics-shared/AnalyticsLayout';
import LineTrendChart from '../../social-accounts-page/analytics/LineTrendChart';
import AnalyticsFrame from '../../website-experience/analytics/AnalyticsFrame';
import Breakdown, { type Measure } from '../../website-experience/analytics/Breakdown';
import { useExperienceWindow } from '../../website-experience/analytics/useExperienceWindow';
import { WEBSITE_CAMPAIGN_ANALYTICS, type CampaignAnalyticsData } from '../queries';

type Figures = WebsiteCampaignFigures;

/** The numbers of one slice, in the words and the formats every part of the page uses. */
function useMeasures() {
  const { t, locale } = useTranslation();
  return useMemo(() => {
    const count = (value: number) => value.toLocaleString(locale);
    const percent = (value: number | null | undefined) => (typeof value === 'number' ? `${value.toLocaleString(locale, { maximumFractionDigits: 1 })}%` : EM_DASH);
    const measures: Measure<Figures>[] = [
      { field: 'impressions', label: t('marketing.websiteCampaigns.figure.impressions'), value: (row) => row.impressions, charted: true },
      { field: 'unique_impressions', label: t('marketing.websiteCampaigns.figure.unique'), value: (row) => row.unique_impressions },
      { field: 'clicks', label: t('marketing.websiteCampaigns.figure.clicks'), value: (row) => row.clicks, charted: true },
      { field: 'cta_clicks', label: t('marketing.websiteCampaigns.figure.ctaClicks'), value: (row) => row.cta_clicks },
      { field: 'ctr', label: t('marketing.websiteCampaigns.figure.ctr'), value: (row) => row.ctr ?? null, text: (row) => percent(row.ctr) },
      { field: 'dismissals', label: t('marketing.websiteCampaigns.figure.dismissals'), value: (row) => row.dismissals },
      { field: 'submissions', label: t('marketing.websiteCampaigns.figure.submissions'), value: (row) => row.submissions },
      { field: 'conversions', label: t('marketing.websiteCampaigns.figure.conversions'), value: (row) => row.conversions, charted: true },
      { field: 'conversion_rate', label: t('marketing.websiteCampaigns.figure.conversionRate'), value: (row) => row.conversion_rate ?? null, text: (row) => percent(row.conversion_rate) },
    ];
    return { count, percent, measures };
  }, [locale, t]);
}

function Totals({ totals }: Readonly<{ totals: Figures }>) {
  const { t } = useTranslation();
  const { count, percent } = useMeasures();
  return (
    <KpiGrid
      tiles={[
        { key: 'impressions', label: t('marketing.websiteCampaigns.figure.impressions'), value: count(totals.impressions), hint: t('marketing.websiteCampaigns.figure.impressionsHint') },
        { key: 'unique', label: t('marketing.websiteCampaigns.figure.unique'), value: count(totals.unique_impressions), hint: t('marketing.websiteCampaigns.figure.uniqueHint') },
        { key: 'ctr', label: t('marketing.websiteCampaigns.figure.ctr'), value: percent(totals.ctr), hint: t('marketing.websiteCampaigns.figure.ctrHint') },
        { key: 'submissions', label: t('marketing.websiteCampaigns.figure.submissions'), value: count(totals.submissions), hint: t('marketing.websiteCampaigns.figure.submissionsHint') },
        { key: 'conversions', label: t('marketing.websiteCampaigns.figure.conversions'), value: count(totals.conversions), hint: t('marketing.websiteCampaigns.figure.conversionsHint') },
        { key: 'conversion-rate', label: t('marketing.websiteCampaigns.figure.conversionRate'), value: percent(totals.conversion_rate), hint: t('marketing.websiteCampaigns.figure.conversionRateHint') },
      ]}
    />
  );
}

function ByDay({ days }: Readonly<{ days: readonly Figures[] }>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const title = t('marketing.websiteExperience.analytics.byDay');
  return (
    <MetricCard title={title} help={t('marketing.websiteCampaigns.figure.byDayHelp')}>
      <LineTrendChart
        labels={days.map(({ key }) => formatDay(key))}
        series={[
          { label: t('marketing.websiteCampaigns.figure.impressions'), values: days.map((day) => day.impressions) },
          { label: t('marketing.websiteCampaigns.figure.clicks'), values: days.map((day) => day.clicks) },
          { label: t('marketing.websiteCampaigns.figure.conversions'), values: days.map((day) => day.conversions) },
        ]}
        ariaLabel={title}
        testId="campaign-days"
      />
    </MetricCard>
  );
}

function Body({ analytics, single }: Readonly<{ analytics: WebsiteCampaignAnalytics; single: boolean }>) {
  const { t } = useTranslation();
  const { measures } = useMeasures();
  const help = t('marketing.websiteCampaigns.figure.splitHelp');
  return (
    <Stack spacing={2}>
      <Totals totals={analytics.totals} />
      <ByDay days={analytics.by_day} />
      {!single && <Breakdown id="website-campaigns-by-campaign" slice="record" title={t('marketing.websiteCampaigns.figure.byCampaign')} help={help} rows={analytics.by_campaign} measures={measures} />}
      <CardGrid>
        <Breakdown id="website-campaigns-by-site" slice="site" title={t('marketing.websiteExperience.analytics.bySite')} help={help} rows={analytics.by_site} measures={measures} />
        <Breakdown id="website-campaigns-by-page" slice="page" title={t('marketing.websiteExperience.analytics.byPage')} help={help} rows={analytics.by_page} measures={measures} />
        <Breakdown id="website-campaigns-by-device" slice="device" title={t('marketing.websiteExperience.analytics.byDevice')} help={help} rows={analytics.by_device} measures={measures} />
        <Breakdown id="website-campaigns-by-component" slice="component" title={t('marketing.websiteExperience.analytics.byComponent')} help={help} rows={analytics.by_component} measures={measures} />
        <Breakdown id="website-campaigns-by-variant" slice="variant" title={t('marketing.websiteCampaigns.figure.byVariant')} help={help} rows={analytics.by_variant} measures={measures} />
      </CardGrid>
    </Stack>
  );
}

const isEmpty = ({ totals }: WebsiteCampaignAnalytics): boolean => totals.impressions + totals.clicks + totals.submissions + totals.dismissals === 0;

/** What visitors saw and did, of one campaign or of all of them. */
export default function CampaignAnalytics({ id }: Readonly<{ id?: string }>) {
  const window = useExperienceWindow(id);
  const { data, error } = useQuery<CampaignAnalyticsData>(WEBSITE_CAMPAIGN_ANALYTICS, { variables: { input: window.input }, fetchPolicy: 'cache-and-network' });
  const analytics = data?.websiteCampaignAnalytics;
  return (
    <AnalyticsFrame window={window} error={analytics ? undefined : error} ready={Boolean(analytics)} empty={!analytics || isEmpty(analytics)}>
      {analytics && <Body analytics={analytics} single={Boolean(id)} />}
    </AnalyticsFrame>
  );
}
