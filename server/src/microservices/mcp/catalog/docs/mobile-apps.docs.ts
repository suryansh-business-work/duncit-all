import { LISTING_TEXT_LIMITS, REMINDER_HOURS, ROLLOUT_PCT } from '@modules/platform/appBuild/store.limits';
import { ACTIVE_DAYS, UPDATE_NOTICE_LIMITS } from '@modules/platform/mobileApp/installs/installs.limits';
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
  'QUERY:installedAppVersions': { args: { active_days: { minimum: ACTIVE_DAYS.min, maximum: ACTIVE_DAYS.max } } },
  'MUTATION:notifyOutdatedAppUsers': {
    args: {
      'input.title': { minLength: 1, maxLength: UPDATE_NOTICE_LIMITS.title },
      'input.body': { minLength: 1, maxLength: UPDATE_NOTICE_LIMITS.body },
      'input.active_days': { minimum: ACTIVE_DAYS.min, maximum: ACTIVE_DAYS.max },
      'input.idempotency_key': { minLength: 8, maxLength: 100 },
    },
  },
  'MUTATION:updateStoreReleaseSettings': { args: { 'input.reminder_hours': { minimum: REMINDER_HOURS.min, maximum: REMINDER_HOURS.max } } },
};
