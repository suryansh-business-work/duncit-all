import type { T } from '../../campaigns/labels';
import type { CampaignNumbers } from '../../campaigns/rates';
import type { SocialMetric } from '../../campaigns/social/queries';
import { metricLabel } from '../../campaigns/social/social-copy';
import type { FigureFormat } from '../../campaigns/social/overview/useFigureFormat';
import type { SocialPostInsight } from './queries';

/** What a figure of one post counts, where its name does not say it. Every key is written out: the translation gate greps for the literal. */
const hintOf = (t: T, metric: SocialMetric): string | undefined =>
  ({
    VIEWS: t('marketing.postInsights.viewsHint'),
    REACH: t('marketing.postInsights.reachHint'),
    ENGAGEMENT: t('marketing.campaigns.social.metric.engagementHint'),
    LIKES: undefined,
    COMMENTS: undefined,
    SHARES: undefined,
    SAVES: undefined,
    LINK_CLICKS: t('marketing.campaigns.social.metric.linkClicksHint'),
    POST_CLICKS: t('marketing.postInsights.postClicksHint'),
    PROFILE_VISITS: t('marketing.postInsights.profileVisitsHint'),
    FOLLOWS: t('marketing.postInsights.followsHint'),
    VIDEO_VIEWS: t('marketing.postInsights.videoViewsHint'),
    WATCH_TIME_S: t('marketing.postInsights.watchTimeHint'),
    AVG_WATCH_S: t('marketing.postInsights.averageWatchHint'),
  })[metric];

export interface InsightTile {
  key: string;
  label: string;
  value: string;
  hint?: string;
}

interface TileArgs {
  t: T;
  numbers: CampaignNumbers;
  format: FigureFormat;
  insight: Pick<SocialPostInsight, 'figures' | 'engagement_rate'>;
}

/** The figures a network gave for a post. One it did not give has no tile. */
export function insightTiles({ t, numbers, format, insight: { figures, engagement_rate } }: TileArgs): InsightTile[] {
  const tiles = figures.flatMap(({ metric, value }): InsightTile[] =>
    value === null ? [] : [{ key: metric.toLowerCase(), label: metricLabel(t, metric), value: format(metric, value), hint: hintOf(t, metric) }]
  );
  if (engagement_rate === null) return tiles;
  return [...tiles, { key: 'engagement_rate', label: t('marketing.social.colEngagementRate'), value: numbers.percent(engagement_rate / 100), hint: t('marketing.campaigns.social.figure.rateHint') }];
}
