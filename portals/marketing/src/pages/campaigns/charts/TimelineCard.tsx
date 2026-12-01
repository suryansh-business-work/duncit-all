import { useMemo } from 'react';
import { EmptyState } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { MetricCard } from '../../analytics-shared/AnalyticsLayout';
import LineTrendChart from '../../social-accounts-page/analytics/LineTrendChart';
import type { CampaignPoint } from '../queries';
import { fillTimeline, pointLabel } from './timeline';

interface Props {
  points: readonly CampaignPoint[];
  /** HOUR or DAY. */
  unit: string;
  /** Posts are seen rather than opened. */
  posts?: boolean;
}

/** Opens and clicks as they came in. Deliveries join them where the channel reports any. */
export default function TimelineCard({ points, unit, posts = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDay, formatClock } = useDateFormat({ timeZoneAware: true });
  const chart = useMemo(() => {
    const filled = fillTimeline(points, unit);
    const delivered = { label: t('marketing.campaigns.column.delivered'), values: filled.map((point) => point.delivered) };
    return {
      labels: filled.map((point) => pointLabel({ formatDay, formatClock }, point.at)),
      series: [
        { label: posts ? t('marketing.campaigns.post.views') : t('marketing.campaigns.column.opened'), values: filled.map((point) => point.opened) },
        { label: t('marketing.common.clicked'), values: filled.map((point) => point.clicked) },
        ...(filled.some((point) => point.delivered > 0) ? [delivered] : []),
      ],
    };
  }, [formatClock, formatDay, points, posts, t, unit]);
  const title = posts ? t('marketing.campaigns.post.timeline') : t('marketing.campaigns.chart.timeline');

  return (
    <MetricCard title={title} help={t('marketing.campaigns.chart.timelineHelp')}>
      {chart.labels.length > 0 ? (
        <LineTrendChart labels={chart.labels} series={chart.series} ariaLabel={title} testId="campaign-timeline" />
      ) : (
        <EmptyState compact title={t('marketing.campaigns.chart.nothingYet')} data-testid="campaign-timeline-empty" />
      )}
    </MetricCard>
  );
}
