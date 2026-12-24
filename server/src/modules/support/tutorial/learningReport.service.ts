import { windowOf } from '@modules/crm/marketing/analytics/marketingAnalytics.window';
import { staffPortalsFor } from './tutorial.audience';
import { LABELS } from './tutorialStaff.service';
import { groupVideos, loadCatalog } from './learningCatalog';
import { knownPortal, loadPerson } from './learningPeople';
import { buildLine, loadLineDocs, summarise, watchedVideos } from './learningLines';
import { progressByUser, progressRows, userDays, videoSums, type DayRow, type ProgressRow } from './learningStats';
import { dailyPoints, hoursOf, portalProgress, studyDays, videoStatus, type ProgressMap } from './learningFigures';
import { currentStreak, longestGap } from './learningStreak';
import { learningVerdict } from './learningVerdict';

export interface UserReportArgs {
  user_id: string;
  from: string;
  to: string;
  portal?: string | null;
}

/**
 * One person's learning over a period, for a manager: the study days, the hours,
 * each recording they played with the flags it earned, and one plain sentence.
 * Figures only (never a score); a day is a calendar day in the admin's time zone.
 */
export async function learningUserReport(args: UserReportArgs) {
  const win = windowOf({ from: args.from, to: args.to });
  const portal = knownPortal(args.portal);
  const person = await loadPerson(args.user_id);
  // What the person may watch, narrowed to the portal asked for.
  const portals = staffPortalsFor(person.roles).filter((key) => !portal || key === portal);

  const catalog = await loadCatalog(portals);
  const [dayMaps, sums, progress] = await Promise.all([
    userDays([person.oid], portals),
    videoSums([person.oid], win.from, win.to, portals),
    progressRows([person.oid], catalog.map((row) => row.id)),
  ]);
  const mine = dayMaps.get(person.id) ?? new Map<string, DayRow>();
  const own = progressByUser(progress).get(person.id) ?? new Map<string, ProgressRow>();
  const figures: ProgressMap = new Map([...own].map(([id, row]) => [id, { completed: row.completed === true, watched_sec: row.watched_sec ?? 0 }]));

  const videos = groupVideos(catalog);
  const countsOf = new Map(videos.flatMap((video) => video.rows.map((row) => [row.id, video.counts] as const)));
  const docs = await loadLineDocs(sums);
  const lines = sums
    .flatMap((sum) => {
      const doc = docs.get(sum.tutorial_id);
      return doc ? [buildLine(doc, sum, own.get(sum.tutorial_id), countsOf.get(sum.tutorial_id), win)] : [];
    })
    .sort((a, b) => b.report.last_watched_at.localeCompare(a.report.last_watched_at));

  const windowDays = new Set(win.days);
  const study = studyDays(mine);
  const inWindow = study.filter((day) => windowDays.has(day));
  const gap = longestGap(inWindow, win.days.length);
  const { flags, counts } = summarise(lines);
  const played = win.days.reduce((sum, day) => sum + (mine.get(day)?.played_sec ?? 0), 0);

  return {
    user_id: person.id,
    name: person.name,
    email: person.email,
    roles: person.roles,
    from: win.from,
    to: win.to,
    videos_total: videos.length,
    videos_completed: videos.filter((video) => videoStatus(video, figures).completed).length,
    hours_watched: hoursOf(played),
    active_days: inWindow.length,
    streak_days: currentStreak(study, win.to),
    longest_gap_days: gap,
    continuous: inWindow.length > 0 && gap === 0,
    verdict: learningVerdict({
      from: win.from,
      to: win.to,
      days: win.days.length,
      active_days: inWindow.length,
      videos_watched: watchedVideos(lines),
      videos_total: videos.length,
      flag_counts: counts,
    }),
    flags,
    daily: dailyPoints(win.days, mine),
    portals: portalProgress(portals, videos, figures, (key) => LABELS.get(key)),
    videos: lines.map((line) => line.report),
  };
}
