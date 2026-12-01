import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { logs } from '@observability/log';
import { auditActorName } from '@utils/audit-actor';
import { applyTableQueryInMemory, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { UserModel } from '@modules/access/user/user.model';
import { AiLimitRequestModel, AiLimitRuleModel } from './aiLimits.model';
import { isLimitableApp } from './aiLimits.attribution';
import { clearReached, type CounterTarget } from './aiLimits.counters';
import { periodEnd, periodKey, periodStart } from './aiLimits.period';
import { oneRow, personRows, placeRows, type AiLimitRow } from './aiLimits.rows';
import { getAiLimitSettings, refuseInput, type AiLimitSettings } from './aiLimits.settings';
import { unpricedModels } from './aiLimits.report';
import { subscriptionTotals } from './aiLimits.subscription';
import { AI_CHANNELS, AI_LIMIT_SCOPES, LIMIT_BOUNDS, type AiLimitScope } from './aiLimits.types';

/**
 * What an admin does with AI limits: read who used what, set a limit, give
 * extra room for this period, switch somebody off, put a limit back to default.
 */

const bad = (message: string, code = 'BAD_USER_INPUT'): GraphQLError => new GraphQLError(message, { extensions: { code } });

/* -------------------------------- target -------------------------------- */

const CHANNEL_KEYS: ReadonlySet<string> = new Set(AI_CHANNELS);

/** A target that exists: a real account, a known channel, a known app. */
export async function assertTarget(scope: string, key: string): Promise<CounterTarget> {
  if (!AI_LIMIT_SCOPES.includes(scope as AiLimitScope)) throw bad('Choose a person, a channel or an app');
  if (scope === 'CHANNEL' && !CHANNEL_KEYS.has(key)) throw bad('That channel is not known');
  if (scope === 'APP' && !isLimitableApp(key)) throw bad('That app is not known');
  if (scope === 'USER' && (!Types.ObjectId.isValid(key) || !(await UserModel.exists({ _id: key })))) {
    throw bad('That person was not found', 'NOT_FOUND');
  }
  return { scope: scope as AiLimitScope, key };
}

/** Only a Super Admin changes their own allowance; anybody else needs a second person. */
export function assertNotOwn(actor: AuthUser, target: CounterTarget): void {
  if (target.scope === 'USER' && target.key === actor.id && !hasRole(actor, ['SUPER_ADMIN'])) {
    throw bad('You cannot change your own AI limit. Ask a Super Admin.', 'FORBIDDEN');
  }
}

/* --------------------------------- rules -------------------------------- */

const usd = z
  .number({ error: 'Enter an amount in USD' })
  .min(0, 'The amount cannot be negative')
  .max(LIMIT_BOUNDS.maxUsd, `The most a limit can be is ${LIMIT_BOUNDS.maxUsd} USD`);
const note = z.string().trim().max(LIMIT_BOUNDS.maxNote, `The note can be ${LIMIT_BOUNDS.maxNote} characters at most`);

const limitSchema = z.object({
  limit_usd: usd.nullish(),
  limit_tokens: z.number().int('Tokens are a whole number').min(1, 'Enter at least 1 token').max(LIMIT_BOUNDS.maxTokens).nullish(),
  unlimited: z.boolean(),
  note: note.nullish(),
});

const extraSchema = z.object({ amount_usd: usd.min(0.01, 'Enter at least 0.01 USD'), note: note.nullish() });

export interface SetLimitInput {
  scope: string;
  key: string;
  limit_usd?: number | null;
  limit_tokens?: number | null;
  unlimited?: boolean | null;
  note?: string | null;
}

async function writeRule(target: CounterTarget, actorId: string, update: Record<string, unknown>): Promise<void> {
  const stamp = { updated_by_id: actorId, updated_by_name: await auditActorName(actorId) };
  await AiLimitRuleModel.findOneAndUpdate({ scope: target.scope, key: target.key }, { $set: { ...update, ...stamp } }, { upsert: true, setDefaultsOnInsert: true });
}

/** After any change of room: the "used up" alert may fire again when the new room is gone. */
async function changed(target: CounterTarget, settings: AiLimitSettings, what: string, actorId: string): Promise<AiLimitRow> {
  const row = await oneRow(target, settings);
  if (row.state !== 'REACHED') await clearReached(target, settings.period);
  logs.server.info('aiLimits', what, { scope: target.scope, key: target.key, user_id: actorId });
  return row;
}

/** Add room for this period only, on top of whatever extra it already has. */
export async function addExtra(target: CounterTarget, amountUsd: number, actorId: string, text: string): Promise<AiLimitRow> {
  const settings = await getAiLimitSettings();
  const period = periodKey(settings.period);
  // A leftover from an earlier period is not room in this one.
  await AiLimitRuleModel.updateOne({ scope: target.scope, key: target.key, bonus_period: { $ne: period } }, { $set: { bonus_usd: 0, bonus_period: period } });
  await writeRule(target, actorId, { bonus_period: period, ...(text ? { note: text } : {}) });
  await AiLimitRuleModel.updateOne({ scope: target.scope, key: target.key }, { $inc: { bonus_usd: amountUsd } });
  return changed(target, settings, 'extra', actorId);
}

/** Raise the limit itself, from whatever it is now. */
export async function raiseLimit(target: CounterTarget, amountUsd: number, actorId: string, text: string): Promise<AiLimitRow> {
  const settings = await getAiLimitSettings();
  const row = await oneRow(target, settings);
  const base = (row.limit_usd ?? 0) - row.bonus_usd;
  await writeRule(target, actorId, { limit_usd: Math.min(base + amountUsd, LIMIT_BOUNDS.maxUsd), ...(text ? { note: text } : {}) });
  return changed(target, settings, 'raise', actorId);
}

/* --------------------------------- people ------------------------------- */

const PEOPLE_TABLE: TableEntityConfig = {
  searchFields: ['name', 'email'],
  sortFields: {
    name: 'name',
    used_usd: 'used_usd',
    used_tokens: 'used_tokens',
    percent: 'percent',
    calls: 'calls',
    blocked_calls: 'blocked_calls',
    limit_usd: 'limit_usd',
    last_used_at: 'last_used_at',
    state: 'state',
  },
  filterFields: {
    state: { type: 'enum' },
    custom: { type: 'boolean' },
    used_usd: { type: 'number' },
    used_tokens: { type: 'number' },
    percent: { type: 'number' },
    calls: { type: 'number' },
    key: { type: 'enum' },
  },
  defaultSort: { used_usd: -1 },
};

const tally = (rows: readonly AiLimitRow[], state: string): number => rows.filter((row) => row.state === state).length;
const sum = (rows: readonly AiLimitRow[], pick: (row: AiLimitRow) => number): number => rows.reduce((total, row) => total + pick(row), 0);
/** The settings as the API speaks them. */
export const settingsPub = (settings: AiLimitSettings) => ({ ...settings, updated_at: settings.updated_at.toISOString(), started_at: settings.started_at.toISOString() });

export const aiLimitsService = {
  settings: async () => settingsPub(await getAiLimitSettings()),

  /** The first screen: the budgets, who is near or over, what waits for an answer, what cost us nothing. */
  async overview() {
    const settings = await getAiLimitSettings();
    const since = periodStart(settings.period);
    const [places, people, pending, subscription, unpriced] = await Promise.all([
      placeRows(settings),
      personRows(settings),
      AiLimitRequestModel.countDocuments({ status: 'PENDING' }),
      subscriptionTotals(since),
      unpricedModels(since),
    ]);
    const { channels } = places;
    return {
      settings: settingsPub(settings),
      period_start: since.toISOString(),
      resets_at: periodEnd(settings.period).toISOString(),
      // Every call is in exactly one channel, so the channels add up to the whole.
      used_usd: sum(channels, (row) => row.used_usd),
      used_tokens: sum(channels, (row) => row.used_tokens),
      calls: sum(channels, (row) => row.calls),
      blocked_calls: sum(channels, (row) => row.blocked_calls) + sum(people, (row) => row.blocked_calls) + sum(places.apps, (row) => row.blocked_calls),
      channels,
      people_total: people.filter((row) => row.calls > 0).length,
      people_near: tally(people, 'NEAR'),
      people_reached: tally(people, 'REACHED'),
      people_blocked: tally(people, 'BLOCKED'),
      top_people: [...people].sort((a, b) => b.used_usd - a.used_usd || b.calls - a.calls).slice(0, 5),
      pending_requests: pending,
      subscription,
      unpriced_models: unpriced,
    };
  },

  async places() {
    return placeRows(await getAiLimitSettings());
  },

  async peopleTable(input?: TableQueryInput | null) {
    return applyTableQueryInMemory(await personRows(await getAiLimitSettings()), input, PEOPLE_TABLE);
  },

  async one(scope: string, key: string) {
    return oneRow(await assertTarget(scope, key), await getAiLimitSettings());
  },

  async setLimit(raw: SetLimitInput, actor: AuthUser) {
    const target = await assertTarget(raw.scope, raw.key);
    assertNotOwn(actor, target);
    const parsed = limitSchema.safeParse({ ...raw, unlimited: raw.unlimited ?? false });
    if (!parsed.success) refuseInput(parsed.error);
    const { limit_usd, limit_tokens, unlimited, note: text } = parsed.data;
    await writeRule(target, actor.id, {
      unlimited,
      limit_usd: unlimited ? null : (limit_usd ?? null),
      limit_tokens: unlimited ? null : (limit_tokens ?? null),
      note: text ?? '',
    });
    return changed(target, await getAiLimitSettings(), 'set', actor.id);
  },

  async addExtra(raw: { scope: string; key: string; amount_usd: number; note?: string | null }, actor: AuthUser) {
    const target = await assertTarget(raw.scope, raw.key);
    assertNotOwn(actor, target);
    const parsed = extraSchema.safeParse(raw);
    if (!parsed.success) refuseInput(parsed.error);
    return addExtra(target, parsed.data.amount_usd, actor.id, parsed.data.note ?? '');
  },

  async setBlocked(raw: { scope: string; key: string; blocked: boolean; note?: string | null }, actor: AuthUser) {
    const target = await assertTarget(raw.scope, raw.key);
    assertNotOwn(actor, target);
    const parsed = note.nullish().safeParse(raw.note);
    if (!parsed.success) refuseInput(parsed.error);
    await writeRule(target, actor.id, { blocked: raw.blocked, ...(parsed.data ? { note: parsed.data } : {}) });
    return changed(target, await getAiLimitSettings(), raw.blocked ? 'block' : 'unblock', actor.id);
  },

  /** Back to the default: the person's own limit, extra and block are all removed. */
  async reset(scope: string, key: string, actor: AuthUser) {
    const target = await assertTarget(scope, key);
    assertNotOwn(actor, target);
    await AiLimitRuleModel.findOneAndDelete({ scope: target.scope, key: target.key });
    return changed(target, await getAiLimitSettings(), 'reset', actor.id);
  },
};
