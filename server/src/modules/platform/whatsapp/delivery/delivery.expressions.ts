import { UNKNOWN_AFTER_MS } from './delivery.lifecycle';

/**
 * The lifecycle of `delivery.lifecycle` as MongoDB aggregation expressions, so
 * the unified log can filter, sort and count by state on the server instead of
 * loading every row. The two must say the same thing; the integration test
 * holds them to it row by row.
 */

type Expr = Record<string, unknown>;

const isSet = (path: string): Expr => ({
  $ne: [{ $ifNull: [path, null] }, null],
});

/**
 * The first value whose test holds, else the fallback: what `$switch` does, written as
 * nested `$cond: [if, then, else]` arrays so no expression is an object with a `then` key.
 */
function firstMatch(branches: ReadonlyArray<readonly [Expr, unknown]>, fallback: unknown): unknown {
  return branches.reduceRight<unknown>((rest, [test, value]) => ({ $cond: [test, value, rest] }), fallback);
}

/** The state a submitted message is in, from the stamps it holds; `submittedAt` is when AiSensy took it. */
function stampsState(submittedAt: string): unknown {
  return firstMatch(
    [
      [isSet('$replied_at'), 'REPLIED'],
      [isSet('$read_at'), 'READ'],
      [isSet('$delivered_at'), 'DELIVERED'],
      [isSet('$expired_at'), 'EXPIRED'],
      [isSet('$failed_at'), 'FAILED'],
      [isSet('$wa_sent_at'), 'SENT'],
      [{ $lt: [{ $ifNull: [submittedAt, '$$NOW'] }, { $subtract: ['$$NOW', UNKNOWN_AFTER_MS] }] }, 'UNKNOWN'],
    ],
    'SUBMITTED'
  );
}

const failedOrRejected: Expr = {
  $cond: [isSet('$failed_at'), 'FAILED', 'REJECTED'],
};

/** `messageLogState`, for a `WaMessageLog` row. */
export const MESSAGE_LOG_STATE = firstMatch(
  [
    [{ $eq: ['$status', 'SENDING'] }, 'QUEUED'],
    [{ $eq: ['$status', 'SKIPPED'] }, 'SKIPPED'],
    [{ $eq: ['$status', 'FAILED'] }, failedOrRejected],
    [{ $eq: ['$status', 'SENT'] }, stampsState('$created_at')],
  ],
  'CREATED'
);

/** `recipientState`, for a campaign recipient row. */
export const RECIPIENT_STATE = firstMatch(
  [
    [{ $in: ['$status', ['PENDING', 'SENDING']] }, 'QUEUED'],
    [{ $eq: ['$status', 'SKIPPED'] }, 'SKIPPED'],
    [{ $eq: ['$status', 'FAILED'] }, { $cond: [{ $or: [isSet('$delivered_at'), isSet('$read_at'), isSet('$replied_at')] }, stampsState('$sent_at'), failedOrRejected] }],
    [{ $eq: ['$status', 'SENT'] }, stampsState('$sent_at')],
  ],
  'CREATED'
);

/** `communicationState`, for a `wa_communications` row. */
export const COMMUNICATION_STATE = firstMatch(
  [
    [{ $in: ['$status', ['QUEUED', 'BATCHED', 'SENDING']] }, 'QUEUED'],
    [{ $in: ['$status', ['SUPPRESSED', 'SKIPPED']] }, 'SKIPPED'],
    [{ $in: ['$status', ['SENT', 'DELIVERED', 'READ', 'FAILED']] }, '$status'],
  ],
  'CREATED'
);

/** Event keys that name who sent a `WaMessageLog` row by hand or by which feature. */
export const SOURCE_BY_EVENT_KEY: Readonly<Record<string, string>> = {
  MANUAL_TEST_SEND: 'TEST',
  TECH_CONNECTION_TEST: 'TEST',
  AUTH_ONE_TIME_CODE: 'OTP',
  OUTREACH: 'OUTREACH',
  AUTOMATION: 'AUTOMATION',
};

/** Where a `WaMessageLog` row came from: a retry, a named feature, or the platform's own scenario. */
export const MESSAGE_LOG_SOURCE: Expr = {
  $cond: [
    isSet('$retry_of'),
    'RETRY',
    firstMatch(
      Object.entries(SOURCE_BY_EVENT_KEY).map(([key, source]) => [{ $eq: ['$event_key', key] }, source] as const),
      'AUTOMATIC'
    ),
  ],
};
