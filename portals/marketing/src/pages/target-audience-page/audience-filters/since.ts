import type { Translator } from '@duncit/app-settings';
import type { Option } from '../helpers';

/** How long ago something may have happened: no opinion, in the last so many days, not in them, ever, never. */
export type SinceState = '' | 'within' | 'not_within' | 'ever' | 'never';

const MAX_DAYS = 3650;

/** A number of days the server can count back, as it is sent; null when it is not one. */
export function wholeDays(raw: string): string | null {
  const days = Number(raw);
  return Number.isInteger(days) && days >= 1 && days <= MAX_DAYS ? String(days) : null;
}

/** Whether this one is asked with a number of days. */
export const isCounted = (since: SinceState): boolean => since === 'within' || since === 'not_within';

export const sinceOptions = (t: Translator['t']): (Option & { value: SinceState })[] => [
  { value: 'within', label: t('marketing.targetAudience.since.within') },
  { value: 'not_within', label: t('marketing.targetAudience.since.notWithin') },
  { value: 'ever', label: t('marketing.targetAudience.since.ever') },
  { value: 'never', label: t('marketing.targetAudience.since.never') },
];
