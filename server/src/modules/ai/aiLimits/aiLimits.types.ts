/**
 * The vocabulary of AI usage limits, in one place.
 *
 * A limit is an allowance of USD (and, when set, tokens) for one period, kept
 * for three kinds of thing: a person, a channel (mWeb, the native app, the
 * portals) and a single app or portal. The same call counts against all three,
 * and the first one that is used up blocks the next call.
 */

/** Whose allowance it is. */
export const AI_LIMIT_SCOPES = ['USER', 'CHANNEL', 'APP'] as const;
export type AiLimitScope = (typeof AI_LIMIT_SCOPES)[number];

/**
 * Where a call came from. The first three carry a budget out of the box;
 * SYSTEM (jobs, webhooks, automations) and OTHER (websites, the public API, an
 * unrecognised client) have none until an admin sets one.
 */
export const AI_CHANNELS = ['MWEB', 'NATIVE', 'PORTAL', 'SYSTEM', 'OTHER'] as const;
export type AiChannel = (typeof AI_CHANNELS)[number];

export const BUDGETED_CHANNELS: ReadonlySet<string> = new Set<AiChannel>(['MWEB', 'NATIVE', 'PORTAL']);

/** How often an allowance starts again. */
export const AI_LIMIT_PERIODS = ['DAY', 'WEEK', 'MONTH'] as const;
export type AiLimitPeriod = (typeof AI_LIMIT_PERIODS)[number];

/** The app key of a call that arrived through a person's own AI client (MCP). */
export const MCP_APP = 'mcp-apps';
/** The app key the Duncit CRM app sends; it is the CRM portal's phone twin, so it counts as a portal. */
export const CRM_APP = 'crm-app';
/** Jobs, webhooks and automations: no app sent the call. */
export const SYSTEM_APP = 'system';

/** USD a person, and each budgeted channel, may spend per period until an admin says otherwise. */
export const DEFAULT_USER_LIMIT_USD = 5;
export const DEFAULT_CHANNEL_LIMIT_USD = 5;

/** The share of an allowance after which it is shown as nearly used. */
export const NEAR_LIMIT_PERCENT = 80;

/** The bounds every form and every API call is held to. */
export const LIMIT_BOUNDS = {
  maxUsd: 100_000,
  maxTokens: 10_000_000_000,
  maxNote: 300,
  reasonMin: 10,
  reasonMax: 500,
  maxAlertEmails: 20,
} as const;

/**
 * Where an allowance stands. UNLIMITED has no ceiling, BLOCKED was switched off
 * by an admin, REACHED is used up, NEAR is past {@link NEAR_LIMIT_PERCENT}.
 */
export const AI_LIMIT_STATES = ['OK', 'NEAR', 'REACHED', 'BLOCKED', 'UNLIMITED'] as const;
export type AiLimitState = (typeof AI_LIMIT_STATES)[number];

/** What stopped a call. */
export const AI_LIMIT_REASONS = ['BLOCKED', 'USD', 'TOKENS'] as const;
export type AiLimitReason = (typeof AI_LIMIT_REASONS)[number];

export const AI_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type AiRequestStatus = (typeof AI_REQUEST_STATUSES)[number];

/** How long an approved increase lasts. */
export const AI_GRANT_MODES = ['THIS_PERIOD', 'ALWAYS'] as const;
export type AiGrantMode = (typeof AI_GRANT_MODES)[number];

/** One allowance resolved for this moment: the ceiling, what is used, and where that leaves it. */
export interface AiAllowance {
  scope: AiLimitScope;
  key: string;
  /** USD for the period; null = no USD ceiling. */
  limit_usd: number | null;
  /** Tokens for the period; null = no token ceiling. */
  limit_tokens: number | null;
  /** The part of `limit_usd` granted for this period only. */
  bonus_usd: number;
  used_usd: number;
  used_tokens: number;
  calls: number;
  blocked_calls: number;
  /** How much of the tighter ceiling is used, 0 and up; 0 when there is no ceiling. */
  percent: number;
  state: AiLimitState;
  /** True when an admin set this one, false when it follows the default. */
  custom: boolean;
  note: string;
}

/** Why a call was refused, in full, so the screen that shows it needs no second read. */
export interface AiLimitRefusal {
  scope: AiLimitScope;
  key: string;
  reason: AiLimitReason;
  limit_usd: number | null;
  limit_tokens: number | null;
  used_usd: number;
  used_tokens: number;
  period: AiLimitPeriod;
  resets_at: string;
  message: string;
}
