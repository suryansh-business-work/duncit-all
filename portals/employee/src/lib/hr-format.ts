import { formatDay, type useTranslation } from '@duncit/app-settings';

export type Translate = ReturnType<typeof useTranslation>['t'];

/** "12 Dec" for one day, "12 Dec to 14 Dec" for a run, in the admin's date format. */
export function dayRange(t: Translate, from: string, to: string): string {
  if (from === to) return formatDay(from);
  return t('employeeSelf.common.range', { vars: { from: formatDay(from), to: formatDay(to) } });
}

/** "Half a day", "1 day" or "3 days" (leave is counted in halves). */
export function dayCount(t: Translate, days: number): string {
  if (days === 0.5) return t('employeeSelf.common.halfDay');
  if (days === 1) return t('employeeSelf.common.oneDay');
  return t('employeeSelf.common.days', { vars: { count: days } });
}
