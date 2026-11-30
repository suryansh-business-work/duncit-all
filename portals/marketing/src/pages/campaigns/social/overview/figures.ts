import type { Kpi } from '../../../analytics-shared/AnalyticsLayout';
import type { T } from '../../labels';
import type { CampaignNumbers } from '../../rates';
import type { SocialCampaignFigure, SocialCampaignInsights, SocialMetric } from '../queries';
import { metricHint, metricLabel } from '../social-copy';
import type { FigureFormat } from './useFigureFormat';

const MINUTE_MS = 60_000;

type Read = Pick<SocialCampaignInsights, 'read_at' | 'next_read_at' | 'figures'>;

/** The network said it was asked too often, in its own words; nothing when it did not. */
export const limitedWhy = ({ figures }: Pick<SocialCampaignInsights, 'figures'>): string => figures.find(({ gap }) => gap === 'RATE_LIMITED')?.why ?? '';

/** From when the network may be asked again: a minute after the last time or, once it has refused, when it is asked next anyway. */
export function freeAt(insights: Read): number {
  const { read_at, next_read_at } = insights;
  const fresh = read_at ? Date.parse(read_at) + MINUTE_MS : 0;
  return limitedWhy(insights) && next_read_at ? Math.max(fresh, Date.parse(next_read_at)) : fresh;
}

interface TileArgs {
  t: T;
  numbers: CampaignNumbers;
  format: FigureFormat;
  insights: Pick<SocialCampaignInsights, 'figures' | 'engagement_rate' | 'posts'>;
}

/** The figures the network gave, each with what it counts. One it gave only for some of the posts says so. */
export function figureTiles({ t, numbers, format, insights: { figures, engagement_rate, posts } }: TileArgs): Kpi[] {
  const total = posts.length;
  const tiles = figures.flatMap(({ metric, value, posts: read }): Kpi[] => {
    if (value === null) return [];
    const partly = t('marketing.campaigns.social.figure.partly', { vars: { n: numbers.count(read), total: numbers.count(total) } });
    return [{ key: metric.toLowerCase(), label: metricLabel(t, metric), value: format(metric, value), hint: read < total ? partly : metricHint(t, metric) }];
  });
  if (engagement_rate === null) return tiles;
  return [...tiles, { key: 'engagement_rate', label: t('marketing.social.colEngagementRate'), value: numbers.percent(engagement_rate / 100), hint: t('marketing.campaigns.social.figure.rateHint') }];
}

export interface Gap {
  why: string;
  metrics: SocialMetric[];
}

/** Why figures are not there: each reason once, with the figures it is about. */
export function gapsOf(figures: readonly SocialCampaignFigure[]): Gap[] {
  const reasons = new Map<string, SocialMetric[]>();
  for (const { metric, gap, why } of figures) {
    if (gap) reasons.set(why, [...(reasons.get(why) ?? []), metric]);
  }
  return [...reasons].map(([why, metrics]) => ({ why, metrics }));
}
