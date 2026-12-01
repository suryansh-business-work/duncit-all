import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, MetricCard } from '../../../analytics-shared/AnalyticsLayout';
import LineTrendChart, { type TrendSeries } from '../../../social-accounts-page/analytics/LineTrendChart';
import type { T } from '../../labels';
import { useCampaignNumbers } from '../../rates';
import type { SocialCampaignTrendPoint } from '../queries';
import { metricLabel } from '../social-copy';
import { countColumn } from './figure-columns';

interface Chart {
  key: string;
  title: string;
  help: string;
  series: TrendSeries[];
}

type Trend = readonly SocialCampaignTrendPoint[];
/** What is drawn. The table has the rest as well. */
type Drawn = 'views' | 'reach' | 'engagement' | 'clicks' | 'followers';

/** A line the network never gave a point of is not drawn. */
const isTold = ({ values }: TrendSeries): boolean => values.some((value) => value !== null);

/** At most two lines on one axis, and only what is counted in the same thing. */
function chartsOf(t: T, trend: Trend): Chart[] {
  const line = (label: string, field: Drawn): TrendSeries => ({ label, values: trend.map((point) => point[field]) });
  const charts: Chart[] = [
    {
      key: 'seen',
      title: t('marketing.campaigns.social.trend.seen'),
      help: t('marketing.campaigns.social.trend.seenHelp'),
      series: [line(metricLabel(t, 'VIEWS'), 'views'), line(metricLabel(t, 'REACH'), 'reach')],
    },
    {
      key: 'did',
      title: t('marketing.campaigns.social.trend.did'),
      help: t('marketing.campaigns.social.trend.didHelp'),
      series: [line(metricLabel(t, 'ENGAGEMENT'), 'engagement'), line(metricLabel(t, 'LINK_CLICKS'), 'clicks')],
    },
    {
      key: 'followers',
      title: t('marketing.social.followersTitle'),
      help: t('marketing.campaigns.social.trend.followersHelp'),
      series: [line(t('marketing.campaigns.post.followers'), 'followers')],
    },
  ];
  return charts.map((chart) => ({ ...chart, series: chart.series.filter(isTold) })).filter(({ series }) => series.length > 0);
}

const getRowId = ({ day }: SocialCampaignTrendPoint) => day;

/** The campaign day by day: as lines, and every day of them as numbers. */
export default function TrendCards({ trend }: Readonly<{ trend: Trend }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDay } = useDateFormat({ timeZoneAware: true });
  const charts = useMemo(() => chartsOf(t, trend), [t, trend]);
  const labels = useMemo(() => trend.map(({ day }) => formatDay(day)), [formatDay, trend]);
  const columns = useMemo<DuncitColumn<SocialCampaignTrendPoint>[]>(
    () => [
      // A day as it reads in the admin's zone, not a moment in it.
      { field: 'day', headerName: t('marketing.social.viewDay'), type: 'date', width: 140, valueGetter: ({ day }) => formatDay(day) },
      countColumn(numbers, 'views', metricLabel(t, 'VIEWS')),
      countColumn(numbers, 'reach', metricLabel(t, 'REACH')),
      countColumn(numbers, 'engagement', metricLabel(t, 'ENGAGEMENT')),
      countColumn(numbers, 'likes', metricLabel(t, 'LIKES')),
      countColumn(numbers, 'comments', metricLabel(t, 'COMMENTS')),
      countColumn(numbers, 'shares', metricLabel(t, 'SHARES')),
      countColumn(numbers, 'saves', metricLabel(t, 'SAVES')),
      countColumn(numbers, 'clicks', metricLabel(t, 'LINK_CLICKS')),
      countColumn(numbers, 'visitors', t('marketing.shortLinks.uniqueVisitors')),
      countColumn(numbers, 'followers', t('marketing.campaigns.post.followers')),
    ],
    [formatDay, numbers, t],
  );
  const fetchRows = useMemo(() => clientTableFetch(trend, (row) => formatDay(row.day), columns), [columns, formatDay, trend]);
  if (trend.length === 0) return null;

  return (
    <>
      <CardGrid>
        {charts.map(({ key, title, help, series }) => (
          <MetricCard key={key} title={title} help={help}>
            <LineTrendChart labels={labels} series={series} ariaLabel={title} testId={`social-trend-${key}`} />
          </MetricCard>
        ))}
      </CardGrid>
      <SectionCard title={t('marketing.campaigns.social.trend.days')}>
        <DuncitTable<SocialCampaignTrendPoint>
          ariaLabel={t('marketing.campaigns.social.trend.days')}
          tableId="marketing-social-campaign-days"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          defaultSort={{ field: 'day', dir: 'desc' }}
        />
      </SectionCard>
    </>
  );
}
