import type { PipelineStage } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import { dayKeys, fillDays } from '@modules/ai/aiFeature/aiFeature.dashboard';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { OPENAI_TASKS, isOpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { round6 } from './aiLimits.allowance';
import { appName, channelName } from './aiLimits.attribution';
import { peopleById, type Person } from './aiLimits.rows';

/**
 * Usage history: who used AI, from which app, on which device and for what,
 * over a range of days. Read from the usage log itself, so it goes back as far
 * as the log does, whatever the limits were at the time.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS = 30;
const MAX_DAYS = 90;
const TOP = 50;

export const reportDays = (input?: number | null): number => {
  const n = Math.floor(Number(input));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_DAYS) : DEFAULT_DAYS;
};

export interface ReportInput {
  range_days?: number | null;
  user_id?: string | null;
  channel?: string | null;
  app?: string | null;
}

interface Bucket {
  _id: string | null;
  calls: number;
  blocked: number;
  tokens: number;
  cost: number;
  last: Date;
}

const SUMS = {
  calls: { $sum: { $cond: [{ $eq: ['$status', 'SKIPPED'] }, 0, 1] } },
  blocked: { $sum: { $cond: [{ $eq: ['$status', 'SKIPPED'] }, 1, 0] } },
  tokens: { $sum: '$total_tokens' },
  cost: { $sum: '$cost_usd' },
  last: { $max: '$created_at' },
} as const;

const by = (field: string): PipelineStage.FacetPipelineStage[] => [
  { $group: { _id: field, ...SUMS } },
  { $sort: { cost: -1, calls: -1 } },
  { $limit: TOP },
];

export interface ReportRow {
  key: string;
  name: string;
  detail: string;
  calls: number;
  /** Calls that were refused before they left: over a limit, or a feature that is off. */
  skipped_calls: number;
  total_tokens: number;
  cost_usd: number;
  last_at: string;
}

type Label = { name: string; detail: string };

/** A row with no value of its own groups under null; the screens read that as ''. */
const keyOf = (bucket: Bucket): string => bucket._id ?? '';

const toRow = (bucket: Bucket, label: Label): ReportRow => ({
  key: keyOf(bucket),
  ...label,
  calls: bucket.calls,
  skipped_calls: bucket.blocked,
  total_tokens: bucket.tokens,
  cost_usd: round6(bucket.cost),
  last_at: bucket.last.toISOString(),
});

const plain = (name: string): Label => ({ name, detail: '' });
const personLabel = (person: Person | undefined): Label => ({ name: person?.name || person?.email || '', detail: person?.name ? person.email : '' });
const taskLabel = (key: string): Label => (isOpenAiTaskKey(key) ? { name: OPENAI_TASKS[key].label, detail: OPENAI_TASKS[key].module } : plain(key));

const PLATFORM_NAMES: Readonly<Record<string, string>> = { ANDROID: 'Android', IOS: 'iPhone', WEB: 'Web browser' };

interface Facets {
  totals: Bucket[];
  people: Bucket[];
  channels: Bucket[];
  apps: Bucket[];
  devices: Bucket[];
  platforms: Bucket[];
  features: Bucket[];
  models: Bucket[];
  days: Bucket[];
}

const DEVICES: PipelineStage.FacetPipelineStage[] = [{ $match: { device: { $nin: ['', null] } } }, ...by('$device')];
const PLATFORMS: PipelineStage.FacetPipelineStage[] = [{ $match: { platform: { $nin: ['', null] } } }, ...by('$platform')];

export async function usageReport(input: ReportInput) {
  const now = new Date();
  const days = reportDays(input.range_days);
  const since = new Date(now.getTime() - days * DAY_MS);
  const zone = getAppTimeZone();
  const match: Record<string, unknown> = { created_at: { $gte: since } };
  if (input.user_id) match.user_id = input.user_id;
  if (input.channel) match.channel = input.channel;
  if (input.app) match.app = input.app;
  const [found] = await OpenAiUsageLogModel.aggregate<Facets>([
    { $match: match },
    {
      $facet: {
        totals: [{ $group: { _id: null, ...SUMS } }],
        people: [{ $match: { user_id: { $nin: ['', null] } } }, ...by('$user_id')],
        channels: by('$channel'),
        apps: by('$app'),
        devices: DEVICES,
        platforms: PLATFORMS,
        features: by('$task'),
        models: by('$model'),
        days: [{ $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at', timezone: zone } }, ...SUMS } }],
      },
    },
  ]);
  const people = await peopleById(found.people.map(keyOf));
  const total = found.totals[0];
  const series = found.days.map((bucket) => ({ date: keyOf(bucket), calls: bucket.calls, total_tokens: bucket.tokens, cost_usd: round6(bucket.cost) }));
  return {
    range_days: days,
    calls: total?.calls ?? 0,
    skipped_calls: total?.blocked ?? 0,
    total_tokens: total?.tokens ?? 0,
    cost_usd: round6(total?.cost ?? 0),
    by_person: found.people.map((bucket) => toRow(bucket, personLabel(people.get(keyOf(bucket))))),
    by_channel: found.channels.map((bucket) => toRow(bucket, plain(channelName(keyOf(bucket))))),
    by_app: found.apps.map((bucket) => toRow(bucket, plain(appName(keyOf(bucket))))),
    by_device: found.devices.map((bucket) => toRow(bucket, plain(keyOf(bucket)))),
    by_platform: found.platforms.map((bucket) => toRow(bucket, plain(PLATFORM_NAMES[keyOf(bucket)] ?? ''))),
    by_feature: found.features.map((bucket) => toRow(bucket, taskLabel(keyOf(bucket)))),
    by_model: found.models.map((bucket) => toRow(bucket, plain(keyOf(bucket)))),
    series: fillDays(dayKeys(since, now, zone), series, (date) => ({ date, calls: 0, total_tokens: 0, cost_usd: 0 })),
  };
}

/** Models called in the period that have no price: their tokens count, their dollars do not. */
export async function unpricedModels(since: Date): Promise<string[]> {
  const models = await OpenAiUsageLogModel.distinct('model', { created_at: { $gte: since }, priced: false, total_tokens: { $gt: 0 } });
  return models.map(String).filter(Boolean);
}
