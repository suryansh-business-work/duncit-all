import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { requestIdentity, type RequestIdentity } from '@observability/requestIdentity';
import { appDateTime } from '@utils/app-time';
import { AiLimitRuleModel, type IAiLimitRule } from './aiLimits.model';
import { resolveAllowance, stopReason } from './aiLimits.allowance';
import { appName, attributionNow, channelName, type AiAttribution } from './aiLimits.attribution';
import { addBlocked, addUsage, claimReached, countersFor, targetId, targetsOf, type CounterTarget, type UsageDelta } from './aiLimits.counters';
import { periodEnd, periodKey } from './aiLimits.period';
import { getAiLimitSettings, type AiLimitSettings } from './aiLimits.settings';
import type { AiAllowance, AiLimitReason, AiLimitRefusal } from './aiLimits.types';

/**
 * The check in front of every AI call, and the count behind it.
 *
 * Both are called by the one OpenAI funnel (services/openai) and by the usage
 * recorder, so a feature cannot spend around its limit by forgetting to ask.
 *
 * Fails OPEN, like the AI Features switch beside it: no database (unit tests)
 * or an unreadable limit answers "go ahead", because a broken counter must not
 * switch every AI feature off at once. The check reads what has been spent so
 * far, so calls already in flight when the last cent goes may end a little over.
 */

/* ------------------------------- reading -------------------------------- */

/** The rules of the given targets, by {@link targetId}. */
export async function rulesFor(targets: readonly CounterTarget[]): Promise<Map<string, IAiLimitRule>> {
  const docs = await AiLimitRuleModel.find({ $or: targets.map(({ scope, key }) => ({ scope, key })) }).lean<IAiLimitRule[]>();
  return new Map(docs.map((doc) => [targetId(doc), doc]));
}

/** The allowances of the given targets right now, in the order asked for. */
export async function allowancesFor(targets: readonly CounterTarget[], settings: AiLimitSettings): Promise<AiAllowance[]> {
  const [rules, counters] = await Promise.all([rulesFor(targets), countersFor(targets, settings.period)]);
  const period = periodKey(settings.period);
  return targets.map((target) => resolveAllowance(target, settings, rules.get(targetId(target)), counters.get(targetId(target)), period));
}

/* ------------------------------- refusing ------------------------------- */

const ownerOf = (allowance: Pick<AiAllowance, 'scope' | 'key'>): string => {
  if (allowance.scope === 'USER') return 'Your';
  return allowance.scope === 'CHANNEL' ? `The ${channelName(allowance.key)}` : `The ${appName(allowance.key)}`;
};

function messageOf(allowance: AiAllowance, reason: AiLimitReason, settings: AiLimitSettings): string {
  if (reason === 'BLOCKED') {
    return allowance.scope === 'USER'
      ? 'AI usage is switched off for your account. You can request it from an admin.'
      : `AI usage is switched off for ${allowance.scope === 'CHANNEL' ? channelName(allowance.key) : appName(allowance.key)}.`;
  }
  const limit = reason === 'USD' ? `$${allowance.limit_usd}` : `${allowance.limit_tokens?.toLocaleString('en-US')} token`;
  return `${ownerOf(allowance)} AI usage limit of ${limit} is used up. It starts again on ${appDateTime(periodEnd(settings.period))}. You can request more.`;
}

export function refusalOf(allowance: AiAllowance, reason: AiLimitReason, settings: AiLimitSettings): AiLimitRefusal {
  return {
    scope: allowance.scope,
    key: allowance.key,
    reason,
    limit_usd: allowance.limit_usd,
    limit_tokens: allowance.limit_tokens,
    used_usd: allowance.used_usd,
    used_tokens: allowance.used_tokens,
    period: settings.period,
    resets_at: periodEnd(settings.period).toISOString(),
    message: messageOf(allowance, reason, settings),
  };
}

/**
 * The refusal of the request in flight, kept beside its identity so the GraphQL
 * plugin can put it on the response whatever the feature did with the failure.
 */
const refusals = new WeakMap<RequestIdentity, AiLimitRefusal>();

/** What stopped an AI call in this request, if anything did. */
export function currentRefusal(): AiLimitRefusal | null {
  const identity = requestIdentity.current();
  return (identity && refusals.get(identity)) ?? null;
}

/**
 * Loaded when it is first needed: the notifier pulls in the email, push and
 * console-link services, which have no business in front of every AI call.
 */
function announce(allowance: AiAllowance, settings: AiLimitSettings): void {
  import('./aiLimits.notify')
    .then(({ alertReached }) => alertReached(allowance, settings))
    .catch((error: unknown) => logs.server.warn('aiLimits', 'announce', { error }));
}

async function refuse(allowance: AiAllowance, reason: AiLimitReason, settings: AiLimitSettings): Promise<AiLimitRefusal> {
  const refusal = refusalOf(allowance, reason, settings);
  const identity = requestIdentity.current();
  if (identity) refusals.set(identity, refusal);
  await addBlocked(allowance, settings.period);
  // Switched off by an admin is not "used up": nobody needs an email about it.
  if (reason !== 'BLOCKED' && (await claimReached(allowance, settings.period))) announce(allowance, settings);
  return refusal;
}

/* -------------------------------- public -------------------------------- */

const databaseReady = (): boolean => mongoose.connection.readyState === 1;

/**
 * Whether this person, on this app, may make one more AI call. Null means yes.
 * The person's own allowance is checked first: it is the one they can ask about.
 * `switchedOffOnly` is for work that costs no AI money, such as hearing a voice
 * message on our own engine: a used-up allowance does not stop it, AI that an
 * admin switched off does.
 */
export async function aiLimitRefusal(
  call: { task: string; user_id?: string | null },
  { switchedOffOnly = false }: { switchedOffOnly?: boolean } = {}
): Promise<AiLimitRefusal | null> {
  if (!databaseReady()) return null;
  try {
    const settings = await getAiLimitSettings();
    if (!settings.enabled || settings.exempt_tasks.includes(call.task)) return null;
    const allowances = await allowancesFor(targetsOf(attributionNow(call.user_id)), settings);
    for (const allowance of allowances) {
      const reason = stopReason(allowance);
      if (reason && (!switchedOffOnly || reason === 'BLOCKED')) return await refuse(allowance, reason, settings);
    }
    return null;
  } catch (error) {
    logs.server.warn('aiLimits', 'guard', { error, msg: 'AI limit unreadable — letting the call through', task: call.task });
    return null;
  }
}

/** Whether an admin switched AI off for this person or the app they are in. Reading it refuses and counts nothing. */
export async function aiSwitchedOff(userId: string): Promise<boolean> {
  const settings = await getAiLimitSettings();
  if (!settings.enabled) return false;
  const allowances = await allowancesFor(targetsOf(attributionNow(userId)), settings);
  return allowances.some((allowance) => stopReason(allowance) === 'BLOCKED');
}

/**
 * Count one finished call, and raise the alert when it used up an allowance.
 * Never throws: accounting must not fail the feature it is counting.
 */
export async function countAiUsage(who: AiAttribution, delta: UsageDelta): Promise<void> {
  if (!databaseReady()) return;
  try {
    const settings = await getAiLimitSettings();
    const targets = targetsOf(who);
    await addUsage(targets, settings.period, delta);
    if (!settings.enabled || (delta.cost_usd <= 0 && delta.tokens <= 0)) return;
    for (const allowance of await allowancesFor(targets, settings)) {
      if (allowance.state !== 'REACHED') continue;
      if (await claimReached(allowance, settings.period)) announce(allowance, settings);
    }
  } catch (error) {
    logs.server.warn('aiLimits', 'count', { error, channel: who.channel, app: who.app });
  }
}
