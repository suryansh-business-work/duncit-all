import { formatBytes } from '@duncit/utils';
/**
 * Numbers the Learning screens show. `Intl` does the units, so no unit name or
 * separator is typed here and each one follows the reader's language.
 */
const number = (value: number, options: Intl.NumberFormatOptions): string =>
  new Intl.NumberFormat(undefined, options).format(Number.isFinite(value) ? value : 0);

/** "3.5 hr" */
export const formatHours = (hours: number): string =>
  number(hours, { style: 'unit', unit: 'hour', unitDisplay: 'short', maximumFractionDigits: 1 });

/** "42 min" */
export const formatMinutes = (minutes: number): string =>
  number(minutes, { style: 'unit', unit: 'minute', unitDisplay: 'short', maximumFractionDigits: 0 });

/** "1.2 GB" */
export const formatGigabytes = (bytes: number): string =>
  number(bytes / 1024 ** 3, { style: 'unit', unit: 'gigabyte', unitDisplay: 'short', maximumFractionDigits: 1 });

/**
 * A stored size as "1.2 GB", or in smaller units when gigabytes would round to
 * nothing; null when no size is recorded, so nobody reads "0 GB" for "not known".
 */
export const formatStorage = (bytes: number | null | undefined): string | null => {
  if (!bytes) return null;
  return bytes < 0.05 * 1024 ** 3 ? formatBytes(bytes) : formatGigabytes(bytes);
};

/** A 0 to 100 figure as "72%". */
export const formatPercent = (percent: number): string => number(percent / 100, { style: 'percent', maximumFractionDigits: 0 });

/** "2.5x" */
export const formatSpeed = (speed: number): string => `${number(speed, { maximumFractionDigits: 1 })}x`;

/** A plain count with the reader's grouping. */
export const formatCount = (value: number): string => number(value, { maximumFractionDigits: 0 });

/** A count as the reader's own short form: 1.2K, 3.4M. */
export const formatCompact = (value: number): string => number(value, { notation: 'compact', maximumFractionDigits: 1 });

/** Seconds as hours, for the content-volume figures. */
export const secondsToHours = (seconds: number): number => seconds / 3600;

/** m:ss or h:mm:ss for a video's length. */
export function formatClock(totalSeconds: number): string {
  const whole = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}
