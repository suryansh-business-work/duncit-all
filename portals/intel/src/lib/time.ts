import { formatDateTime } from '@duncit/app-settings';

/**
 * "2 min ago" for the last few days, then the admin-configured date format.
 * The words come from the catalogue (`intel.time.*`), never hard-coded.
 */

type Translate = (key: string, opts?: { vars?: Record<string, string | number> }) => string;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "in 12 min" for something due later; a date further away than a day is shown in the admin-configured format. */
export function untilTime(iso: string | null | undefined, t: Translate, now = Date.now()): string {
  const at = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(at) || at - now < MIN) return t('intel.time.soon');
  if (at - now < HOUR) return t('intel.time.inMinutes', { vars: { count: Math.round((at - now) / MIN) } });
  if (at - now < DAY) return t('intel.time.inHours', { vars: { count: Math.round((at - now) / HOUR) } });
  return formatDateTime(new Date(at).toISOString());
}

export function relativeTime(iso: string | null | undefined, t: Translate, now = Date.now()): string {
  if (!iso) return t('intel.time.never');
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return t('intel.time.never');
  const diff = Math.max(0, now - at);
  if (diff < MIN) return t('intel.time.justNow');
  if (diff < HOUR) return t('intel.time.minutesAgo', { vars: { count: Math.floor(diff / MIN) } });
  if (diff < DAY) return t('intel.time.hoursAgo', { vars: { count: Math.floor(diff / HOUR) } });
  if (diff < 7 * DAY) return t('intel.time.daysAgo', { vars: { count: Math.floor(diff / DAY) } });
  return formatDateTime(iso);
}
