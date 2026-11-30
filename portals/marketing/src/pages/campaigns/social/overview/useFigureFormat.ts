import { useCallback } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { formatDuration } from '../../../activity-page/runFormat';
import { useCampaignNumbers } from '../../rates';
import type { SocialMetric } from '../queries';

/** Counted in seconds; every other figure is a count. */
const IN_SECONDS: ReadonlySet<SocialMetric> = new Set<SocialMetric>(['WATCH_TIME_S', 'AVG_WATCH_S']);

export type FigureFormat = (metric: SocialMetric, value: number) => string;

/** A figure as it is read: a count, or how long. */
export function useFigureFormat(): FigureFormat {
  const { t } = useTranslation();
  const { count } = useCampaignNumbers();
  return useCallback((metric, value) => (IN_SECONDS.has(metric) ? formatDuration(value * 1000, t) : count(value)), [count, t]);
}
