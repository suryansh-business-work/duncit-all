/**
 * How many people Meta lets the business start a conversation with in a rolling
 * 24 hours, read from what Meta calls the limit. The limit is the business
 * portfolio's, shared by every number in it. Only this reads a tier: what is
 * stored, and what AiSensy and Meta answer, stays as it was written.
 */

/** A count of people, null for no limit, NOT_SET before the first message, undefined when it cannot be read. */
export type DailyLimit = number | null | 'NOT_SET' | undefined;

const TIERS: ReadonlyMap<string, DailyLimit> = new Map<string, DailyLimit>([
  ['TIER_50', 50],
  ['TIER_250', 250],
  ['TIER_2K', 2_000],
  ['TIER_10K', 10_000],
  ['TIER_100K', 100_000],
  ['TIER_UNLIMITED', null],
  ['UNLIMITED', null],
  ['-1', null],
  ['TIER_NOT_SET', 'NOT_SET'],
]);

/**
 * Meta has no limit under this. A smaller number in a text is the place of a
 * tier in somebody's ladder (AiSensy's `tier_2`), never a count of people.
 */
const SMALLEST = 50;

/** Meta's legacy number: -1 is no limit. */
function fromNumber(value: number): DailyLimit {
  if (value === -1) return null;
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

export function dailyLimit(raw: unknown): DailyLimit {
  if (typeof raw === 'number') return fromNumber(raw);
  if (typeof raw !== 'string') return undefined;
  const tier = raw.trim().toUpperCase();
  if (TIERS.has(tier)) return TIERS.get(tier);
  // A size Meta has not announced yet (TIER_5K), or its plain number as it was stored ("2000").
  const size = /^(?:TIER_)?(\d+)$/.exec(tier) ?? /^TIER_(\d+)(K)$/.exec(tier);
  if (!size) return undefined;
  const people = Number(size[1]) * (size[2] ? 1_000 : 1);
  return people >= SMALLEST ? people : undefined;
}

export type DailyLimitState = 'LIMITED' | 'UNLIMITED' | 'NOT_SET' | 'UNKNOWN';

export interface DailyLimitView {
  /** Null unless the state is LIMITED. */
  daily_limit: number | null;
  daily_limit_state: DailyLimitState;
}

/** The same, as the API answers it. */
export function dailyLimitView(raw: unknown): DailyLimitView {
  const limit = dailyLimit(raw);
  if (typeof limit === 'number') return { daily_limit: limit, daily_limit_state: 'LIMITED' };
  if (limit === null) return { daily_limit: null, daily_limit_state: 'UNLIMITED' };
  return { daily_limit: null, daily_limit_state: limit ?? 'UNKNOWN' };
}

/** Whether an audience is more than the limit allows. A limit nobody can read stops nobody. */
export function isOverDailyLimit(raw: unknown, people: number): boolean {
  const limit = dailyLimit(raw);
  return typeof limit === 'number' && people > limit;
}
