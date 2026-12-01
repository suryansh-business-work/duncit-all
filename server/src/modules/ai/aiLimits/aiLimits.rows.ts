import { Types } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import { UserModel } from '@modules/access/user/user.model';
import { AiLimitRuleModel, AiUsageCounterModel, type IAiLimitRule, type IAiUsageCounter } from './aiLimits.model';
import { resolveAllowance } from './aiLimits.allowance';
import { appName, channelName, limitableApps } from './aiLimits.attribution';
import { targetId, type CounterTarget } from './aiLimits.counters';
import { periodKey } from './aiLimits.period';
import type { AiLimitSettings } from './aiLimits.settings';
import { AI_CHANNELS, type AiAllowance } from './aiLimits.types';

/** The rows the admin screens list: one allowance with its owner's name on it. */

/** More people than this used AI in one period: the ones who spent least are left off the list. */
const PEOPLE_CAP = 5000;

export interface AiLimitRow extends AiAllowance {
  id: string;
  name: string;
  email: string;
  photo: string;
  last_used_at: string | null;
  updated_by_name: string;
  updated_at: string | null;
  [key: string]: unknown;
}

export interface Person {
  name: string;
  email: string;
  photo: string;
}

interface LeanPerson {
  _id: Types.ObjectId;
  profile?: { first_name?: string; last_name?: string; profile_photo?: string };
  auth?: { email?: string };
}

const PERSON_FIELDS = 'profile.first_name profile.last_name profile.profile_photo auth.email';

const toPerson = (user: LeanPerson): Person => ({
  name: `${user.profile?.first_name ?? ''} ${user.profile?.last_name ?? ''}`.trim(),
  email: user.auth?.email ?? '',
  photo: user.profile?.profile_photo ?? '',
});

/** Names, addresses and photos of a set of accounts, in one projected read. */
export async function peopleById(ids: readonly string[]): Promise<Map<string, Person>> {
  const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id));
  if (valid.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: valid } }).select(PERSON_FIELDS).lean<LeanPerson[]>();
  return new Map(users.map((user) => [user._id.toString(), toPerson(user)]));
}

/** Up to ten active accounts whose name or email starts with what was typed. */
export async function searchPeople(search: string): Promise<Array<Person & { id: string }>> {
  const term = search.trim();
  if (term.length < 2) return [];
  const rx = escapedSearchRegex(term);
  const users = await UserModel.find({
    'metadata.status': 'ACTIVE',
    $or: [{ 'profile.first_name': rx }, { 'profile.last_name': rx }, { 'auth.email': rx }],
  })
    .select(PERSON_FIELDS)
    .limit(10)
    .lean<LeanPerson[]>();
  return users.map((user) => ({ id: user._id.toString(), ...toPerson(user) }));
}

const NOBODY: Person = { name: '', email: '', photo: '' };

function ownerOf(target: CounterTarget, people: ReadonlyMap<string, Person>): Person {
  if (target.scope === 'USER') return people.get(target.key) ?? NOBODY;
  return { ...NOBODY, name: target.scope === 'CHANNEL' ? channelName(target.key) : appName(target.key) };
}

export function toRow(allowance: AiAllowance, owner: Person, rule: IAiLimitRule | undefined, counter: IAiUsageCounter | undefined): AiLimitRow {
  return {
    ...allowance,
    ...owner,
    id: targetId(allowance),
    last_used_at: counter?.last_at ? counter.last_at.toISOString() : null,
    updated_by_name: rule?.updated_by_name ?? '',
    updated_at: rule?.updated_at ? rule.updated_at.toISOString() : null,
  };
}

async function rowsFor(targets: readonly CounterTarget[], settings: AiLimitSettings, rules: ReadonlyMap<string, IAiLimitRule>, counters: ReadonlyMap<string, IAiUsageCounter>): Promise<AiLimitRow[]> {
  const people = await peopleById(targets.flatMap((target) => (target.scope === 'USER' ? [target.key] : [])));
  const period = periodKey(settings.period);
  return targets.map((target) => {
    const rule = rules.get(targetId(target));
    const counter = counters.get(targetId(target));
    return toRow(resolveAllowance(target, settings, rule, counter, period), ownerOf(target, people), rule, counter);
  });
}

const byTarget = <T extends CounterTarget>(docs: readonly T[]): Map<string, T> => new Map(docs.map((doc) => [targetId(doc), doc]));

/** Everybody who used AI this period, and everybody with a limit of their own. */
export async function personRows(settings: AiLimitSettings): Promise<AiLimitRow[]> {
  const [counters, rules] = await Promise.all([
    AiUsageCounterModel.find({ scope: 'USER', period: periodKey(settings.period) }).sort({ cost_usd: -1 }).limit(PEOPLE_CAP).lean<IAiUsageCounter[]>(),
    AiLimitRuleModel.find({ scope: 'USER' }).lean<IAiLimitRule[]>(),
  ]);
  const keys = [...new Set([...counters.map((c) => c.key), ...rules.map((r) => r.key)])];
  return rowsFor(keys.map((key) => ({ scope: 'USER' as const, key })), settings, byTarget(rules), byTarget(counters));
}

/** The channels, and every app a limit can be set for or that used AI this period. */
export async function placeRows(settings: AiLimitSettings): Promise<{ channels: AiLimitRow[]; apps: AiLimitRow[] }> {
  const scopes = { $in: ['CHANNEL', 'APP'] };
  const [counters, rules] = await Promise.all([
    AiUsageCounterModel.find({ scope: scopes, period: periodKey(settings.period) }).lean<IAiUsageCounter[]>(),
    AiLimitRuleModel.find({ scope: scopes }).lean<IAiLimitRule[]>(),
  ]);
  const channelKeys = [...AI_CHANNELS];
  const appKeys = limitableApps().map((app) => app.key);
  const rows = await rowsFor(
    [...channelKeys.map((key) => ({ scope: 'CHANNEL' as const, key })), ...appKeys.map((key) => ({ scope: 'APP' as const, key }))],
    settings,
    byTarget(rules),
    byTarget(counters),
  );
  return {
    channels: rows.filter((row) => row.scope === 'CHANNEL'),
    // Busiest first; an app nobody used keeps its alphabetical place after them.
    apps: rows.filter((row) => row.scope === 'APP').sort((a, b) => b.used_usd - a.used_usd || b.calls - a.calls),
  };
}

/** One allowance with its owner's name. */
export async function oneRow(target: CounterTarget, settings: AiLimitSettings): Promise<AiLimitRow> {
  const [rule, counter] = await Promise.all([
    AiLimitRuleModel.findOne({ scope: target.scope, key: target.key }).lean<IAiLimitRule>(),
    AiUsageCounterModel.findOne({ scope: target.scope, key: target.key, period: periodKey(settings.period) }).lean<IAiUsageCounter>(),
  ]);
  const [row] = await rowsFor([target], settings, byTarget(rule ? [rule] : []), byTarget(counter ? [counter] : []));
  return row;
}
