import { SocialPostQualityModel, type CalendarRef, type ParameterScore, type SocialCalendarKind } from './social.quality.model';
import { loadCalendarSettings } from './social.calendar.settings';
import type { QualityMark } from './social.quality';
import { groupBy } from './social.breakdowns';
import { socialPublishService } from './social.publish.service';
import type { SocialPlatform } from './social.types';

/**
 * How good the posts of a range are: their scores on the calendar's own
 * entries, where each parameter stands across them, and which posts to look at
 * first. Counted from the checks already made; nothing is asked of the AI.
 */
const SHOWN = 5;

interface ScoredItem {
  id: string;
  kind: string;
  platforms: string[];
  quality: QualityMark;
}

const average = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const round1 = (value: number): number => Math.round(value * 10) / 10;

const isScored = <T extends { quality: QualityMark | null }>(item: T): item is T & { quality: QualityMark } => item.quality !== null;

/** Where each parameter stands across the checked posts, the weakest first. A parameter no longer kept still counts for what it judged. */
async function parameterAverages(items: readonly ScoredItem[]) {
  const byKind = groupBy(items, (item) => item.kind);
  if (byKind.size === 0) return [];
  const rows = await SocialPostQualityModel.find({ $or: [...byKind].map(([kind, own]) => ({ kind, post_id: { $in: own.map((item) => item.id) } })) })
    .select('parameters')
    .lean<{ parameters: ParameterScore[] }[]>();
  const scores = groupBy(rows.flatMap((row) => row.parameters), (parameter) => parameter.name);
  const parameters = [...scores].map(([name, own]) => ({ name, average_score: round1(average(own.map((item) => item.score))), posts: own.length }));
  parameters.sort((a, b) => a.average_score - b.average_score);
  return parameters;
}

function platformAverages(items: readonly ScoredItem[]) {
  const pairs = items.flatMap((item) => item.platforms.map((platform) => ({ platform, score: item.quality.score })));
  const platforms = [...groupBy(pairs, (pair) => pair.platform)].map(([platform, own]) => ({
    platform,
    posts: own.length,
    average_score: Math.round(average(own.map((pair) => pair.score))),
  }));
  platforms.sort((a, b) => b.average_score - a.average_score);
  return platforms;
}

/** The whole range's report, for one network when it is given. */
export async function qualityReport(from: string, to: string, platform?: SocialPlatform | null) {
  const [items, settings] = await Promise.all([socialPublishService.calendar(from, to, platform), loadCalendarSettings()]);
  const scored = items.filter(isScored);
  const ranked = [...scored];
  ranked.sort((a, b) => a.quality.score - b.quality.score);
  const strong = [...ranked].reverse().filter((item) => item.quality.score >= settings.quality_min_score);
  const toCheck: CalendarRef[] = items.flatMap((item) => (item.quality && !item.quality.stale ? [] : [{ kind: item.kind as SocialCalendarKind, id: item.id }]));
  return {
    min_score: settings.quality_min_score,
    posts: items.length,
    checked: scored.length,
    stale: scored.filter((item) => item.quality.stale).length,
    below_min: scored.filter((item) => item.quality.score < settings.quality_min_score).length,
    average_score: scored.length > 0 ? Math.round(average(scored.map((item) => item.quality.score))) : null,
    parameters: await parameterAverages(scored),
    platforms: platformAverages(scored),
    weakest: ranked.filter((item) => item.quality.score < settings.quality_min_score).slice(0, SHOWN),
    best: strong.slice(0, SHOWN),
    to_check: toCheck,
  };
}
