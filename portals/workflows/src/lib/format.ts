import { parseApiError } from '@duncit/utils';
import type { Translate } from '@duncit/shell';

/** Values as the console writes them. */

export const errorMessage = (error: unknown, fallback: string): string => parseApiError(error) || fallback;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

export function formatDuration(ms: number | null | undefined, t: Translate): string {
  if (ms === null || ms === undefined) return t('workflows.common.notMeasured');
  if (ms < MINUTE) return t('workflows.common.seconds', { vars: { n: (ms / SECOND).toFixed(ms < 10 * SECOND ? 1 : 0) } });
  if (ms < HOUR) return t('workflows.common.minutes', { vars: { m: Math.floor(ms / MINUTE), s: Math.round((ms % MINUTE) / SECOND) } });
  return t('workflows.common.hours', { vars: { h: Math.floor(ms / HOUR), m: Math.round((ms % HOUR) / MINUTE) } });
}

export function formatRate(rate: number | null | undefined, t: Translate): string {
  if (rate === null || rate === undefined) return t('workflows.common.notMeasured');
  return t('workflows.common.percent', { vars: { n: Math.round(rate * 100) } });
}

export const formatCount = (value: number, locale: string): string => value.toLocaleString(locale);

/** A JSON text as an object; anything else is an empty one. */
export function parseObject(json: string): Record<string, unknown> {
  const parsed = parseJson(json);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}

export function parseJson(json: string): unknown {
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return undefined;
  }
}

/** A value for a person to read: text as it is, data indented. Cut data is shown as it came. */
export function prettyJson(json: string): string {
  const parsed = parseJson(json);
  if (parsed === undefined) return json;
  if (typeof parsed === 'string') return parsed;
  return parsed === null ? '' : JSON.stringify(parsed, null, 2);
}

/** One value a line, without the empty ones. */
export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
