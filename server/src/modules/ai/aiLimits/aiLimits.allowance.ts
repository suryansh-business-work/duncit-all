import type { IAiLimitRule, IAiUsageCounter } from './aiLimits.model';
import type { CounterTarget } from './aiLimits.counters';
import type { AiLimitSettings } from './aiLimits.settings';
import { BUDGETED_CHANNELS, NEAR_LIMIT_PERCENT, type AiAllowance, type AiLimitReason, type AiLimitState } from './aiLimits.types';

/**
 * The arithmetic of one allowance, with no database and no clock in it: what
 * the ceiling is, how much of it is gone, and whether the next call may run.
 */

/** Money is compared and shown to a millionth of a dollar, the same as it is stored. */
export const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

type Ceilings = Pick<AiAllowance, 'limit_usd' | 'limit_tokens' | 'bonus_usd'>;

/** The default USD ceiling of a target nobody set a limit for. */
function defaultUsd(target: CounterTarget, settings: AiLimitSettings): number | null {
  if (target.scope === 'USER') return settings.default_user_usd;
  if (target.scope === 'CHANNEL' && BUDGETED_CHANNELS.has(target.key)) return settings.default_channel_usd;
  return null;
}

/** The ceilings in force: the target's own when set, else the default, plus this period's extra. */
export function ceilingsOf(target: CounterTarget, settings: AiLimitSettings, rule: IAiLimitRule | undefined, period: string): Ceilings {
  if (rule?.unlimited) return { limit_usd: null, limit_tokens: null, bonus_usd: 0 };
  const base = rule?.limit_usd ?? defaultUsd(target, settings);
  const bonus = rule && rule.bonus_period === period ? rule.bonus_usd : 0;
  const defaultTokens = target.scope === 'USER' ? settings.default_user_limit_tokens : null;
  return {
    limit_usd: base === null ? null : round6(base + bonus),
    limit_tokens: rule?.limit_tokens ?? defaultTokens,
    bonus_usd: base === null ? 0 : bonus,
  };
}

/** How much of one ceiling is used; a ceiling of zero is used up before the first call. */
const share = (used: number, limit: number | null): number => {
  if (limit === null) return 0;
  return limit <= 0 ? 100 : (used / limit) * 100;
};

function stateOf(ceilings: Ceilings, percent: number, blocked: boolean): AiLimitState {
  if (blocked) return 'BLOCKED';
  if (ceilings.limit_usd === null && ceilings.limit_tokens === null) return 'UNLIMITED';
  if (percent >= 100) return 'REACHED';
  return percent >= NEAR_LIMIT_PERCENT ? 'NEAR' : 'OK';
}

/** One allowance as it stands right now. */
export function resolveAllowance(
  target: CounterTarget,
  settings: AiLimitSettings,
  rule: IAiLimitRule | undefined,
  counter: IAiUsageCounter | undefined,
  period: string,
): AiAllowance {
  const ceilings = ceilingsOf(target, settings, rule, period);
  const used_usd = round6(counter?.cost_usd ?? 0);
  const used_tokens = counter?.tokens ?? 0;
  const percent = Math.round(Math.max(share(used_usd, ceilings.limit_usd), share(used_tokens, ceilings.limit_tokens)) * 10) / 10;
  return {
    scope: target.scope,
    key: target.key,
    ...ceilings,
    used_usd,
    used_tokens,
    calls: counter?.calls ?? 0,
    blocked_calls: counter?.blocked_calls ?? 0,
    percent,
    state: stateOf(ceilings, percent, rule?.blocked ?? false),
    custom: Boolean(rule && (rule.limit_usd !== null || rule.limit_tokens !== null || rule.unlimited)),
    note: rule?.note ?? '',
  };
}

/** Why the next call may not run on this allowance, or null when it may. */
export function stopReason(allowance: AiAllowance): AiLimitReason | null {
  if (allowance.state === 'BLOCKED') return 'BLOCKED';
  if (allowance.state !== 'REACHED') return null;
  const overUsd = allowance.limit_usd !== null && allowance.used_usd >= allowance.limit_usd;
  return overUsd ? 'USD' : 'TOKENS';
}
