import { LISTING_TEXT_LIMITS, REMINDER_HOURS, ROLLOUT_PCT } from '@modules/platform/appBuild/store.limits';
import type { ArgDoc, FieldDocs } from '../field-docs';

/**
 * Tech › Mobile Applications. What each argument means is in the GraphQL schema;
 * these are the ranges GraphQL cannot say, the same numbers the services check.
 */

const LISTING_ARGS: Record<string, ArgDoc> = Object.fromEntries(
  Object.entries(LISTING_TEXT_LIMITS).map(([field, maxLength]) => [`input.${field}`, { maxLength }])
);

export const MOBILE_APP_DOCS: FieldDocs = {
  'MUTATION:pushAppBuildToPlayStore': { args: { rollout_pct: { minimum: ROLLOUT_PCT.min, maximum: ROLLOUT_PCT.full } } },
  'MUTATION:changePlayRollout': { args: { rollout_pct: { minimum: ROLLOUT_PCT.min, maximum: ROLLOUT_PCT.maxStaged } } },
  'MUTATION:updateStoreListing': { args: LISTING_ARGS },
  'MUTATION:updateStoreReleaseSettings': { args: { 'input.reminder_hours': { minimum: REMINDER_HOURS.min, maximum: REMINDER_HOURS.max } } },
};
