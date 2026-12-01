import type { TutorialInsightDay } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/shell';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The figures a day carries, in the order they are offered. */
export const DAILY_METRICS = ['views', 'plays', 'likes', 'comments', 'saves', 'shares', 'downloads', 'helpful'] as const;
export type DailyMetric = (typeof DAILY_METRICS)[number];

export const isDailyMetric = (value: string | null): value is DailyMetric =>
  (DAILY_METRICS as readonly string[]).includes(value ?? '');

/** Every key written out once, so the translation gate can see it. */
export function metricLabel(t: Translate, metric: DailyMetric): string {
  const labels: Record<DailyMetric, string> = {
    views: t('support.tutorialInsights.kpiViews'),
    plays: t('support.tutorialInsights.kpiPlays'),
    likes: t('support.tutorialInsights.kpiLikes'),
    comments: t('support.tutorialInsights.kpiComments'),
    saves: t('support.tutorialInsights.kpiSaves'),
    shares: t('support.tutorialInsights.kpiShares'),
    downloads: t('support.tutorialInsights.kpiDownloads'),
    helpful: t('support.tutorialInsights.kpiHelpful'),
  };
  return labels[metric];
}

export const valuesOf = (daily: readonly TutorialInsightDay[], metric: DailyMetric): number[] =>
  daily.map((day) => day[metric]);
