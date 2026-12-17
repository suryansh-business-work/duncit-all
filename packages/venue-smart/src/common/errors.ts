import { firstGraphQLError, parseApiError } from '@duncit/utils';
import type { FloorT } from './copy';

/** The `extensions.code` of a failed call, or '' when it carried none (a network failure). */
export function smartErrorCode(err: unknown): string {
  const code = firstGraphQLError(err)?.extensions?.code;
  return typeof code === 'string' ? code : '';
}

/** The server said this Venue Smart feature is switched off. */
export const isFeatureOff = (err: unknown): boolean => smartErrorCode(err) === 'FEATURE_DISABLED';

/** The server's own sentence for a failed call, or the page's when it sent none. */
export const smartErrorMessage = (t: FloorT, err: unknown, fallbackKey: string): string => parseApiError(err, t(fallbackKey));
