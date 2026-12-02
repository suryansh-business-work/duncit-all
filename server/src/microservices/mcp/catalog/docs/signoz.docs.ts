import { SIGNOZ_LIMITS } from '@modules/platform/signoz/signoz.limits';
import type { ArgDoc, FieldDocs } from '../field-docs';

/**
 * SigNoz (logs_signoz_*): the limits the service checks, and where to start.
 * What each argument means is in the GraphQL schema.
 */

const FILTER_ARGS: Record<string, ArgDoc> = {
  'input.surface': { maxLength: SIGNOZ_LIMITS.surfaceChars },
  'input.search': { maxLength: SIGNOZ_LIMITS.textChars },
  'input.page': { maxLength: SIGNOZ_LIMITS.nameChars },
  'input.component': { maxLength: SIGNOZ_LIMITS.nameChars },
  'input.user_id': { maxLength: SIGNOZ_LIMITS.surfaceChars },
};

export const SIGNOZ_DOCS: FieldDocs = {
  'QUERY:signozSummary': {
    summary:
      'Start here for "what is breaking": counts of errors and warnings for a time range (default the last 24 hours, at most 31 days), per app/portal and environment, the top messages and the pages they come from. Then read the records with logs_signoz_logs.',
    args: FILTER_ARGS,
  },
  'QUERY:signozLogs': {
    summary:
      'The warning and error records themselves, newest first, with message, stack, page, component, URL, app version and data.* attributes. Narrow by surface (app or portal key), level, environment, text, page, component, user id and time; page with offset while has_more is true.',
    args: {
      ...FILTER_ARGS,
      'input.limit': { minimum: 1, maximum: SIGNOZ_LIMITS.maxLimit },
      'input.offset': { minimum: 0, maximum: SIGNOZ_LIMITS.maxOffset },
    },
  },
};
