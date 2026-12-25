import { appFormat } from '@utils/app-time';
import { toObjectId } from './tutorial.mappers';
import type { TutorialLanguage } from './tutorial.model';
import { LABELS, requireStaffPortals } from './tutorialStaff.service';
import { groupVideos, loadCatalog, type CatalogRow, type CatalogVideo } from './learningCatalog';
import { currentStreak, longestStreak, shiftDay } from './learningStreak';
import { progressByUser, progressRows, userDays, type DayRow, type ProgressRow } from './learningStats';
import {
  dailyPoints,
  hoursOf,
  pct,
  playlistProgress,
  portalProgress,
  studyDays,
  videoStatus,
  type ProgressMap,
} from './learningFigures';
import { CONTINUE_LIMIT, DASHBOARD_DAYS_DEFAULT, DASHBOARD_DAYS_MAX, DASHBOARD_DAYS_MIN, round1 } from './learning.constants';

/** The window of the chart: 7 to 90 days, 30 when left out. */
export const dashboardDays = (asked: number | null | undefined): number =>
  Math.min(DASHBOARD_DAYS_MAX, Math.max(DASHBOARD_DAYS_MIN, Math.trunc(asked ?? DASHBOARD_DAYS_DEFAULT)));

/** The recording of a video the person touched last (by `field`), with its row. */
function latest(video: CatalogVideo, own: ReadonlyMap<string, ProgressRow>, field: 'last_watched_at' | 'completed_at') {
  const touched = video.rows.flatMap((row) => {
    const progress = own.get(row.id);
    const at = progress?.[field];
    return progress && at ? [{ row, progress, at }] : [];
  });
  return touched.sort((a, b) => b.at.getTime() - a.at.getTime())[0] ?? null;
}

/** One card of "continue watching" / "recently completed": the recording, where they are, and the video's numbers. */
function itemOf(video: CatalogVideo, row: CatalogRow, progress: ProgressRow) {
  return {
    tutorial_id: row.id,
    title: row.title,
    thumbnail_url: row.thumbnail_url,
    portal: row.portal,
    playlist: row.playlist || null,
    position_sec: progress.position_sec ?? 0,
    duration_sec: row.duration_sec,
    watched_pct: pct(progress.watched_sec ?? 0, row.duration_sec),
    view_count: video.counts.view_count,
    like_count: video.counts.like_count,
    comment_count: video.counts.comment_count,
  };
}

/**
 * The signed-in person's own learning. Videos are counted once whatever their
 * language: finishing the English or the Hindi recording finishes the video.
 */
export async function myLearningDashboard(
  userId: string,
  roles: readonly string[],
  daysAsked?: number | null,
  now = new Date(),
  language?: TutorialLanguage | null
) {
  const portals = requireStaffPortals(roles);
  const user_id = toObjectId(userId, 'user');
  const days = dashboardDays(daysAsked);
  const today = appFormat(now, 'yyyy-MM-dd');
  const window = Array.from({ length: days }, (_, index) => shiftDay(today, index + 1 - days));

  const catalog = await loadCatalog(portals);
  const [dayMaps, progress] = await Promise.all([userDays([user_id], portals), progressRows([user_id], catalog.map((row) => row.id))]);
  const mine = dayMaps.get(userId) ?? new Map<string, DayRow>();
  const own = progressByUser(progress).get(userId) ?? new Map<string, ProgressRow>();
  const figures: ProgressMap = new Map([...own].map(([id, row]) => [id, { completed: row.completed === true, watched_sec: row.watched_sec ?? 0 }]));

  const videos = groupVideos(catalog, language || undefined);
  const states = videos.map((video) => videoStatus(video, figures));
  const completed = states.filter((state) => state.completed).length;
  const study = studyDays(mine);
  const windowSet = new Set(window);
  const played = [...mine.values()].reduce((sum, day) => sum + day.played_sec, 0);

  const resume = videos.flatMap((video, index) => {
    const state = states[index];
    const touched = state.started && !state.completed ? latest(video, own, 'last_watched_at') : null;
    return touched ? [{ at: touched.at, item: itemOf(video, touched.row, touched.progress) }] : [];
  });
  const finished = videos.flatMap((video, index) => {
    const touched = states[index].completed ? latest(video, own, 'completed_at') : null;
    return touched ? [{ at: touched.at, item: itemOf(video, touched.row, touched.progress) }] : [];
  });
  const newest = (list: { at: Date; item: ReturnType<typeof itemOf> }[]) =>
    list
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, CONTINUE_LIMIT)
      .map(({ item }) => item);

  return {
    videos_total: videos.length,
    videos_completed: completed,
    videos_in_progress: states.filter((state) => state.started && !state.completed).length,
    percent_complete: pct(completed, videos.length),
    hours_total_content: hoursOf(videos.reduce((sum, video) => sum + video.lead.duration_sec, 0)),
    hours_watched: hoursOf(played),
    bytes_total: videos.reduce((sum, video) => sum + video.lead.size_bytes, 0),
    streak_days: currentStreak(study, today),
    longest_streak_days: longestStreak(study),
    active_days: study.filter((day) => windowSet.has(day)).length,
    today_minutes: round1((mine.get(today)?.played_sec ?? 0) / 60),
    daily: dailyPoints(window, mine),
    portals: portalProgress(portals, videos, figures, (portal) => LABELS.get(portal)),
    playlists: playlistProgress(videos, figures),
    continue_watching: newest(resume),
    recently_completed: newest(finished),
  };
}
