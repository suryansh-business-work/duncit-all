import { firstGraphQLError } from '@duncit/utils';
import { formatValue } from '../../entity-analytics/format';

export { asCount, asDuration, asPercent, type Translate } from '../../product/labels';
// Clickstream also hears from the CRM app, so its platforms are its own list, not the member apps'.
export { platformLabel } from './labels';

/** A share the server sends as 0 to 1, written as a percentage. */
export const asShare = (value: number | null | undefined) =>
  value === null || value === undefined ? formatValue(null, 'PERCENT') : formatValue(value * 100, 'PERCENT');

export const asBytes = (value: number | null | undefined) => formatValue(value, 'BYTES');

export const asDecimal = (value: number | null | undefined) => formatValue(value, 'DECIMAL');

/** The server's error code (FEATURE_DISABLED, CONFLICT, FORBIDDEN…), when it sent one. */
export function errorCode(error: unknown): string | undefined {
  const code = firstGraphQLError(error)?.extensions?.code;
  return typeof code === 'string' ? code : undefined;
}

/** A filename-safe stamp of now, for downloads. */
export const fileStamp = (now: Date = new Date()) => now.toISOString().slice(0, 19).replaceAll(':', '-');
