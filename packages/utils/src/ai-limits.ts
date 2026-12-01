import { firstGraphQLError } from './parse-api-error';
import { formatMoney } from './format-money';

/**
 * AI usage limits, as mWeb, the native app, the CRM app and every portal read
 * them: the note the server puts on a response when a limit stopped an AI call,
 * a person's own usage, and the words and figures both are shown with. One copy
 * of the rules, because the four apps must say the same thing.
 */

/** The code a refused AI call carries when the feature raises it. */
export const AI_LIMIT_ERROR_CODE = 'AI_LIMIT_REACHED';
/** The code a refused AI turn carries when it fails over a stream or a REST route. */
export const AI_LIMIT_STREAM_CODE = 'LIMIT_REACHED';
/** The person's own AI usage page: mWeb's route and the native app's deep link. */
export const AI_USAGE_PATH = '/account/ai-usage';
/** The key the refusal travels under, on a response and on its first error. */
const EXTENSION = 'ai_limit';

export type AiLimitScopeKey = 'USER' | 'CHANNEL' | 'APP';
export type AiLimitStateKey = 'OK' | 'NEAR' | 'REACHED' | 'BLOCKED' | 'UNLIMITED';
export type AiLimitPeriodKey = 'DAY' | 'WEEK' | 'MONTH';

/** Why an AI call was refused. Empty figures when only the code is known. */
export interface AiLimitNotice {
  scope: AiLimitScopeKey;
  reason: 'BLOCKED' | 'USD' | 'TOKENS';
  limit_usd: number | null;
  limit_tokens: number | null;
  used_usd: number;
  used_tokens: number;
  /** ISO instant the allowance starts again; '' when unknown. */
  resets_at: string;
  /** The server's own sentence; '' when unknown. */
  message: string;
}

const UNKNOWN: AiLimitNotice = { scope: 'USER', reason: 'USD', limit_usd: null, limit_tokens: null, used_usd: 0, used_tokens: 0, resets_at: '', message: '' };

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null;
const numberOr = <T>(value: unknown, fallback: T): number | T => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const textOr = (value: unknown): string => (typeof value === 'string' ? value : '');
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

/** The refusal as the server wrote it, with anything odd put back to a safe value. */
function toNotice(raw: Loose): AiLimitNotice {
  return {
    scope: oneOf(raw.scope, ['USER', 'CHANNEL', 'APP'], 'USER'),
    reason: oneOf(raw.reason, ['BLOCKED', 'USD', 'TOKENS'], 'USD'),
    limit_usd: numberOr(raw.limit_usd, null),
    limit_tokens: numberOr(raw.limit_tokens, null),
    used_usd: numberOr(raw.used_usd, 0),
    used_tokens: numberOr(raw.used_tokens, 0),
    resets_at: textOr(raw.resets_at),
    message: textOr(raw.message),
  };
}

const noticeIn = (extensions: unknown): AiLimitNotice | null =>
  isObject(extensions) && isObject(extensions[EXTENSION]) ? toNotice(extensions[EXTENSION]) : null;

/**
 * The refusal in one GraphQL response, or null when no limit was met. Reads the
 * response itself and each of its errors, so a feature that answered anyway and
 * one that failed under a code of its own are both noticed.
 */
export function aiLimitInResponse(response: unknown): AiLimitNotice | null {
  if (!isObject(response)) return null;
  const direct = noticeIn(response.extensions);
  if (direct) return direct;
  const errors = Array.isArray(response.errors) ? response.errors : [];
  for (const error of errors) {
    if (!isObject(error)) continue;
    const found = noticeIn(error.extensions);
    if (found) return found;
    if (isObject(error.extensions) && error.extensions.code === AI_LIMIT_ERROR_CODE) return { ...UNKNOWN, message: textOr(error.message) };
  }
  return null;
}

/** The refusal in anything an operation threw: Apollo's errors, graphql-request's, or an app's own ApiError. */
export function aiLimitInError(error: unknown): AiLimitNotice | null {
  if (!isObject(error)) return null;
  const first = firstGraphQLError(error);
  if (first) return aiLimitInResponse({ errors: [first] });
  if (isObject(error.response)) return aiLimitInResponse(error.response);
  return aiLimitInResponse({ errors: [error] });
}

/** The refusal behind a bare code, the way a stream or a REST route reports it. */
export function aiLimitFromCode(code: unknown, message = ''): AiLimitNotice | null {
  return code === AI_LIMIT_STREAM_CODE || code === AI_LIMIT_ERROR_CODE ? { ...UNKNOWN, message } : null;
}

/** AI an admin switched off, as a control that is off for that reason explains it. */
export const aiSwitchedOffNotice = (): AiLimitNotice => ({ ...UNKNOWN, reason: 'BLOCKED' });

/* ------------------------------- figures -------------------------------- */

/**
 * AI is billed in USD, and the amounts span six orders of magnitude: one check
 * costs a fraction of a cent, a month of them costs real money. A fixed
 * precision breaks at one end or the other, so it follows the number.
 */
export function aiUsd(value: number): string {
  const n = Number(value) || 0;
  if (n === 0) return '$0';
  const abs = Math.abs(n);
  if (abs < 0.01) return formatMoney(n, { symbol: '$', decimals: 6, grouping: false });
  if (abs < 1) return formatMoney(n, { symbol: '$', decimals: 4, grouping: false });
  return formatMoney(n, { symbol: '$', decimals: 2 });
}

/** A round limit reads "$5"; one with cents keeps them. */
export const aiLimitUsd = (value: number): string => (Number.isInteger(value) ? `$${value.toLocaleString()}` : aiUsd(value));

/** Token counts are read as magnitudes, so they are grouped. */
export const aiTokens = (value: number): string => Number(value || 0).toLocaleString();

/** A share for a progress bar, kept inside the bar. */
export const aiPercent = (percent: number): number => Math.min(100, Math.max(0, Math.round(percent)));

/* --------------------------------- copy --------------------------------- */

/** What the state of an allowance is called. Literal keys, so the translation gate sees each one. */
export const AI_STATE_KEYS: Readonly<Record<AiLimitStateKey, string>> = {
  OK: 'aiLimits.state.OK',
  NEAR: 'aiLimits.state.NEAR',
  REACHED: 'aiLimits.state.REACHED',
  BLOCKED: 'aiLimits.state.BLOCKED',
  UNLIMITED: 'aiLimits.state.UNLIMITED',
};

export const AI_PERIOD_KEYS: Readonly<Record<AiLimitPeriodKey, string>> = {
  DAY: 'aiLimits.period.DAY',
  WEEK: 'aiLimits.period.WEEK',
  MONTH: 'aiLimits.period.MONTH',
};

export const AI_REQUEST_STATUS_KEYS: Readonly<Record<'PENDING' | 'APPROVED' | 'REJECTED', string>> = {
  PENDING: 'aiLimits.request.status.PENDING',
  APPROVED: 'aiLimits.request.status.APPROVED',
  REJECTED: 'aiLimits.request.status.REJECTED',
};

/** The tone a state is drawn in; each app maps it to its own colour tokens. */
export const AI_STATE_TONES: Readonly<Record<AiLimitStateKey, 'success' | 'warning' | 'error' | 'info'>> = {
  OK: 'success',
  NEAR: 'warning',
  REACHED: 'error',
  BLOCKED: 'error',
  UNLIMITED: 'info',
};

/** The title and the sentence of the "limit reached" dialog, by whose limit it is. */
export function aiLimitCopyKeys(notice: Pick<AiLimitNotice, 'scope' | 'reason'>): { title: string; body: string } {
  if (notice.reason === 'BLOCKED') return { title: 'aiLimits.dialog.blockedTitle', body: 'aiLimits.dialog.blockedBody' };
  if (notice.scope === 'USER') return { title: 'aiLimits.dialog.title', body: 'aiLimits.dialog.body' };
  return { title: 'aiLimits.dialog.sharedTitle', body: 'aiLimits.dialog.sharedBody' };
}

/* ------------------------------ own usage ------------------------------- */

/** One line of a person's usage: a feature, an app or a device. */
export interface AiUsageLine {
  key: string;
  name: string;
  calls: number;
  total_tokens: number;
  cost_usd: number;
}

/** A person's request for more, as their own page lists it. */
export interface AiUsageRequest {
  id: string;
  requested_usd: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  granted_usd: number | null;
  decision_note: string;
  created_at: string;
}

/** What the API takes when somebody asks for more. */
export interface AiUsageRequestInput {
  amount_usd: number;
  reason: string;
}

/** A person's own AI usage, exactly the fields the pages ask the API for. */
export interface MyAiUsageView {
  enabled: boolean;
  period: AiLimitPeriodKey;
  resets_at: string;
  limit_usd: number | null;
  limit_tokens: number | null;
  bonus_usd: number;
  used_usd: number;
  used_tokens: number;
  calls: number;
  percent: number;
  state: AiLimitStateKey;
  can_use: boolean;
  stopped_by: AiLimitScopeKey | null;
  stopped_name: string;
  by_feature: AiUsageLine[];
  by_app: AiUsageLine[];
  by_device: AiUsageLine[];
  subscription_calls: number;
  pending_request: AiUsageRequest | null;
  requests: AiUsageRequest[];
}

/** USD left, or null when there is no ceiling. Never below zero. */
export const aiUsdLeft = (usage: Pick<MyAiUsageView, 'limit_usd' | 'used_usd'>): number | null =>
  usage.limit_usd === null ? null : Math.max(0, usage.limit_usd - usage.used_usd);

/**
 * The one sentence under the meter: why AI is stopped, or that it is fine.
 * A shared budget that ran out is said by name — "mWeb" — because the person's
 * own meter beside it still shows room.
 */
export function aiUsageMessageKey(usage: Pick<MyAiUsageView, 'enabled' | 'can_use' | 'stopped_by' | 'state'>): string {
  if (!usage.enabled) return 'aiLimits.page.off';
  if (!usage.can_use && usage.stopped_by !== 'USER') return 'aiLimits.page.sharedStopped';
  if (usage.state === 'BLOCKED') return 'aiLimits.page.blocked';
  if (!usage.can_use) return 'aiLimits.page.stopped';
  if (usage.state === 'NEAR') return 'aiLimits.page.near';
  return usage.state === 'UNLIMITED' ? 'aiLimits.page.unlimited' : 'aiLimits.page.fine';
}

/** Lines worth showing: the ones with a name, most used first, a handful at most. */
export const aiTopLines = (lines: readonly AiUsageLine[], count = 5): AiUsageLine[] =>
  lines
    .filter((line) => line.name !== '')
    .sort((a, b) => b.cost_usd - a.cost_usd || b.calls - a.calls)
    .slice(0, count);

/** The bounds the request form and the server share. */
export const AI_REQUEST_BOUNDS = { minUsd: 0.01, maxUsd: 100_000, reasonMin: 10, reasonMax: 500 } as const;
