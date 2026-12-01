import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { SocialApiError } from '../../../social/providers/http';
import { SOCIAL_METRICS, type InsightAccount, type InsightDay, type InsightPost, type MetricGap, type Needs, type Presence, type Reading, type SocialMetric } from './insight.types';

/** Writing down what a network said, and reading a refusal as the reason a figure is missing. */

/** A figure, or why there is none. */
export type Outcome = number | MetricGap;

export const blank = (): Reading => ({ figures: {}, gaps: {} });

export function put(reading: Reading, metric: SocialMetric, outcome: Outcome): void {
  if (typeof outcome !== 'number') {
    reading.gaps[metric] = outcome;
    return;
  }
  reading.figures[metric] = outcome;
  delete reading.gaps[metric];
}

/** Every one of these missing, for one reason. */
export function missing(metrics: readonly SocialMetric[], gap: MetricGap): Reading {
  const reading = blank();
  for (const metric of metrics) put(reading, metric, gap);
  return reading;
}

/** A count as a network may send it: a number, or digits in quotes. */
export function numberIn(value: unknown): number | null {
  const read = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof read === 'number' && Number.isFinite(read) ? read : null;
}

export const orGap = (value: unknown, gap: MetricGap = 'NOT_YET'): Outcome => numberIn(value) ?? gap;

/** What people did with a post, added up where the network gives no total of its own. */
const ENGAGED: readonly SocialMetric[] = ['likes', 'comments', 'shares', 'saves'];

function addUp(reading: Reading): void {
  const known = ENGAGED.flatMap((metric) => reading.figures[metric] ?? []);
  if (known.length > 0) put(reading, 'engagement', known.reduce((sum, value) => sum + value, 0));
}

/** A reading with an answer for every figure: what the network never counts says so, and what it did not mention is not there yet. */
export function whole(reading: Reading, supported: readonly SocialMetric[]): Reading {
  if (supported.includes('engagement') && reading.figures.engagement === undefined) addUp(reading);
  for (const metric of SOCIAL_METRICS) {
    if (reading.figures[metric] !== undefined || reading.gaps[metric]) continue;
    reading.gaps[metric] = supported.includes(metric) ? 'NOT_YET' : 'NOT_SUPPORTED';
  }
  return reading;
}

export const metricsOf = (needs: Needs): SocialMetric[] => SOCIAL_METRICS.filter((metric) => needs[metric] !== undefined);

/** Whether the connection may read something. One that never recorded what it was granted is let try. */
export const allowed = (scopes: InsightAccount['scopes'], needs: readonly string[]): boolean =>
  needs.length === 0 || scopes.length === 0 || needs.some((scope) => scopes.includes(scope));

/** Graph's codes for being asked too often: the app's, the person's, the Page's, and one range for business use cases. */
const META_RATE: ReadonlySet<number> = new Set([4, 17, 32, 341, 613]);
const isMetaRate = (code: number): boolean => META_RATE.has(code) || (code >= 80_000 && code <= 80_014);
const isMetaPermission = (code: number): boolean => code === 3 || code === 10 || (code >= 200 && code <= 299);
/** An unknown metric, and no metric at all. */
const META_METRIC: ReadonlySet<number> = new Set([100, 3001]);
const META_NO_OBJECT = 33;
/** Meta's own bad moments. */
const META_PASSING: ReadonlySet<number> = new Set([1, 2]);

function metaGap(error: SocialApiError): MetricGap | null {
  const code = error.code ?? 0;
  if (/not enough viewers/i.test(error.message)) return 'NOT_ENOUGH_DATA';
  if (isMetaRate(code)) return 'RATE_LIMITED';
  if (isMetaPermission(code)) return 'MISSING_PERMISSION';
  if (META_PASSING.has(code)) return 'UNAVAILABLE';
  if (!META_METRIC.has(code)) return null;
  return error.subcode === META_NO_OBJECT ? 'POST_NOT_FOUND' : 'NOT_SUPPORTED';
}

const BY_STATUS: Readonly<Partial<Record<number, MetricGap>>> = { 402: 'ACCESS_LEVEL', 404: 'POST_NOT_FOUND', 426: 'API_VERSION', 429: 'RATE_LIMITED' };

/** How Google and X word a 403 that is not about the person's permission. */
const FORBIDDEN: readonly (readonly [RegExp, MetricGap])[] = [
  [/has not been used in project|is disabled|accessnotconfigured|service_disabled/i, 'API_NOT_ENABLED'],
  [/quota|rate ?limit/i, 'RATE_LIMITED'],
  [/access level|attached to a project|not enrolled/i, 'ACCESS_LEVEL'],
];

/** Why a call gave no figure. */
export function gapOf(error: unknown): MetricGap {
  if (!(error instanceof SocialApiError)) return 'UNAVAILABLE';
  if (error.expired) return 'RECONNECT';
  const said = metaGap(error) ?? BY_STATUS[error.status];
  if (said) return said;
  if (error.status === 403) return FORBIDDEN.find(([words]) => words.test(error.message))?.[1] ?? 'MISSING_PERMISSION';
  return error.status >= 500 ? 'UNAVAILABLE' : 'NOT_SUPPORTED';
}

/** Refusals that are the whole account's: asking about its next post would only be refused again. */
const STOPS: ReadonlySet<MetricGap> = new Set(['RECONNECT', 'RATE_LIMITED']);

const stopOf = (reading: Reading): MetricGap | null => Object.values(reading.gaps).find((gap) => STOPS.has(gap)) ?? null;

/** Posts, or days, read one after another, so a network is never asked about many at once. */
export async function inTurn<T>(items: readonly T[], keyOf: (item: T) => string, supported: readonly SocialMetric[], read: (item: T) => Promise<Reading>): Promise<Map<string, Reading>> {
  let stopped: MetricGap | null = null;
  const readings = await inSequence(items, async (item): Promise<[string, Reading]> => {
    const reading = stopped ? missing(supported, stopped) : await read(item).catch((error: unknown) => missing(supported, gapOf(error)));
    stopped ??= stopOf(reading);
    return [keyOf(item), whole(reading, supported)];
  });
  return new Map(readings);
}

/** Posts looked up one by one, on a network that refuses one it no longer has. */
export async function lookEach(posts: readonly InsightPost[], ask: (id: string) => Promise<unknown>): Promise<Map<string, Presence>> {
  let stopped = false;
  const found = await inSequence(posts, async ({ external_id }): Promise<[string, Presence]> => {
    if (stopped) return [external_id, 'UNKNOWN'];
    const gap = await ask(external_id).then(() => null, gapOf);
    if (gap === null) return [external_id, 'THERE'];
    stopped = STOPS.has(gap);
    return [external_id, gap === 'POST_NOT_FOUND' ? 'GONE' : 'UNKNOWN'];
  });
  return new Map(found);
}

/** Posts looked up many at a time, on a network that leaves out the ones it no longer has. */
export async function lookTogether(
  posts: readonly InsightPost[],
  atOnce: number,
  ask: (ids: readonly string[]) => Promise<ReadonlySet<string>>
): Promise<Map<string, Presence>> {
  const found = await inSequence(chunks(posts.map(postKey), atOnce), async (ids) => {
    const there = await ask(ids).catch(() => null);
    const absent: Presence = there === null ? 'UNKNOWN' : 'GONE';
    return ids.map((id): [string, Presence] => [id, there?.has(id) ? 'THERE' : absent]);
  });
  return new Map(found.flat());
}

/** Days by their keys, oldest first, and the ends of them. There is always at least one. */
export function spanOf(days: readonly InsightDay[]): { keys: string[]; first: string; last: string } {
  const keys = days.map((day) => day.key).sort((a, b) => a.localeCompare(b));
  const [first] = keys;
  const [last] = [...keys].reverse();
  return { keys, first, last };
}

export const postKey = (post: InsightPost): string => post.external_id;
