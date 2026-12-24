import { ACTIVE_DAY_MIN_SEC, round1 } from './learning.constants';
import type { CatalogVideo } from './learningCatalog';

/**
 * The figures a dashboard and a report are made of, as pure functions of the
 * catalog (what exists), the person's progress (what they did) and their days.
 */
export interface ProgressLite {
  completed: boolean;
  watched_sec: number;
}
/** A person's progress by recording (tutorial id). */
export type ProgressMap = ReadonlyMap<string, ProgressLite>;

export interface DayTotals {
  played_sec: number;
  fast_sec: number;
  completions: number;
}

export const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Where a person stands on one video: completing either language completes it. */
export function videoStatus(video: CatalogVideo, progress: ProgressMap) {
  const mine = video.rows.map((row) => progress.get(row.id)).filter((item): item is ProgressLite => item !== undefined);
  const covered = Math.max(0, ...mine.map((item) => item.watched_sec));
  return {
    completed: mine.some((item) => item.completed),
    started: covered > 0,
    covered_sec: Math.min(video.lead.duration_sec > 0 ? video.lead.duration_sec : covered, covered),
  };
}

export interface PortalProgressRow {
  portal: string;
  label: string | null;
  videos_total: number;
  videos_completed: number;
  seconds_total: number;
  seconds_watched: number;
  bytes_total: number;
}

/** One row per portal, in the order given, even when it has no video. */
export function portalProgress(
  portals: readonly string[],
  videos: readonly CatalogVideo[],
  progress: ProgressMap,
  labelOf: (portal: string) => string | undefined
): PortalProgressRow[] {
  return portals.map((portal) => {
    const own = videos.filter((video) => video.portal === portal);
    const states = own.map((video) => videoStatus(video, progress));
    return {
      portal,
      label: labelOf(portal) ?? null,
      videos_total: own.length,
      videos_completed: states.filter((state) => state.completed).length,
      seconds_total: own.reduce((sum, video) => sum + video.lead.duration_sec, 0),
      seconds_watched: Math.round(states.reduce((sum, state) => sum + state.covered_sec, 0)),
      bytes_total: own.reduce((sum, video) => sum + video.lead.size_bytes, 0),
    };
  });
}

export interface PlaylistProgressRow {
  portal: string;
  playlist: string;
  slug: string;
  videos_total: number;
  videos_completed: number;
  seconds_total: number;
}

/** One row per playlist (a video with no playlist is in none), in the order they first appear. */
export function playlistProgress(videos: readonly CatalogVideo[], progress: ProgressMap): PlaylistProgressRow[] {
  const rows = new Map<string, PlaylistProgressRow>();
  for (const video of videos) {
    if (!video.playlist) continue;
    const key = `${video.portal}\u0000${video.playlist}`;
    const row = rows.get(key) ?? { portal: video.portal, playlist: video.playlist, slug: video.slug, videos_total: 0, videos_completed: 0, seconds_total: 0 };
    row.videos_total += 1;
    row.videos_completed += videoStatus(video, progress).completed ? 1 : 0;
    row.seconds_total += video.lead.duration_sec;
    rows.set(key, row);
  }
  return [...rows.values()];
}

export interface DailyPointRow {
  date: string;
  minutes: number;
  videos_completed: number;
  fast_minutes: number;
}

/** One point per day of the window, oldest first; a day with nothing is zero. */
export function dailyPoints(days: readonly string[], totals: ReadonlyMap<string, DayTotals>): DailyPointRow[] {
  return days.map((date) => {
    const day = totals.get(date);
    return {
      date,
      minutes: round1((day?.played_sec ?? 0) / 60),
      videos_completed: day?.completions ?? 0,
      fast_minutes: round1((day?.fast_sec ?? 0) / 60),
    };
  });
}

/** The days with enough watching to count as a study day, from day totals. */
export const studyDays = (totals: ReadonlyMap<string, DayTotals>): string[] =>
  [...totals.entries()].filter(([, day]) => day.played_sec >= ACTIVE_DAY_MIN_SEC).map(([date]) => date);

/** Part of a whole as a percentage with one decimal; 0 when there is no whole. */
export const pct = (part: number, whole: number): number => (whole > 0 ? round1(Math.min(100, (part / whole) * 100)) : 0);

/** The hours in seconds, one decimal. */
export const hoursOf = (seconds: number): number => round1(seconds / 3600);

/** The middle value of the figures, the mean of the two in the middle for an even count; 0 for none. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : round1((sorted[mid - 1] + sorted[mid]) / 2);
}

/** The mean of the figures, one decimal; 0 for none. */
export const mean = (values: readonly number[]): number => (values.length === 0 ? 0 : round1(values.reduce((sum, value) => sum + value, 0) / values.length));
