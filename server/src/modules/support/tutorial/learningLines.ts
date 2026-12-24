import type { Types } from 'mongoose';
import { TutorialModel } from './tutorial.model';
import type { VideoCounts } from './learningCatalog';
import { countFlags, personFlags, sumFacts, videoFlags, type FlagFacts } from './learningFlags';
import type { ProgressRow, VideoSum } from './learningStats';
import { pct, round2 } from './learningFigures';
import { videoKey, type LearningFlag } from './learning.constants';

/**
 * One line of a person's report: a recording they played in the period, what
 * they did with it and the flags it earned. Built the same way for the one
 * person's report and for each row of the team overview.
 */
export interface LineDoc {
  _id: Types.ObjectId;
  title: string;
  portal?: string | null;
  playlist?: string | null;
  pair_key?: string | null;
  duration_sec?: number;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
}

export interface VideoLine {
  /** The video: its pair key, or the recording itself. */
  key: string;
  played_sec: number;
  facts: FlagFacts;
  flags: LearningFlag[];
  report: {
    tutorial_id: string;
    title: string;
    portal: string;
    playlist: string | null;
    duration_sec: number;
    coverage_pct: number;
    completed: boolean;
    watch_seconds: number;
    skipped_seconds: number;
    skip_count: number;
    avg_speed: number;
    max_speed: number;
    sessions: number;
    first_watched_at: string;
    last_watched_at: string;
    flags: LearningFlag[];
    view_count: number;
    like_count: number;
    comment_count: number;
  };
}

/** The recordings (any status) behind these sums, by id. */
export async function loadLineDocs(sums: readonly VideoSum[]): Promise<Map<string, LineDoc>> {
  const ids = [...new Set(sums.map((sum) => sum.tutorial_id))];
  if (ids.length === 0) return new Map();
  const docs = await TutorialModel.find({ _id: { $in: ids } })
    .select('title portal playlist pair_key duration_sec view_count like_count comment_count')
    .lean<LineDoc[]>();
  return new Map(docs.map((doc) => [String(doc._id), doc]));
}

interface Period {
  /** Midnight of the first day, inclusive. */
  start: Date;
  /** Midnight after the last day, exclusive. */
  end: Date;
}

/** The line of one recording; `counts` are the video's (both languages together) when the catalog knows it. */
export function buildLine(doc: LineDoc, sum: VideoSum, progress: ProgressRow | undefined, counts: VideoCounts | undefined, period: Period): VideoLine {
  const duration = doc.duration_sec ?? 0;
  const completedAt = progress?.completed_at ?? null;
  const facts: FlagFacts = {
    duration_sec: duration,
    watch_seconds: sum.played_sec,
    wall_seconds: sum.wall_sec,
    fast_seconds: sum.fast_sec,
    hidden_seconds: sum.hidden_sec,
    muted_seconds: sum.muted_sec,
    skipped_sec: sum.skipped_sec,
  };
  const flags = videoFlags(facts, {
    completed_here: progress?.completed === true && completedAt !== null && completedAt >= period.start && completedAt < period.end,
    completed_manual: progress?.completed_manual === true,
    total_wall_seconds: progress?.wall_seconds ?? 0,
    duration_sec: duration,
  });
  return {
    key: videoKey(doc),
    played_sec: sum.played_sec,
    facts,
    flags,
    report: {
      tutorial_id: String(doc._id),
      title: doc.title,
      portal: doc.portal ?? '',
      playlist: doc.playlist || null,
      duration_sec: duration,
      coverage_pct: pct(progress?.watched_sec ?? 0, duration),
      completed: progress?.completed === true,
      watch_seconds: Math.round(sum.played_sec),
      skipped_seconds: Math.round(sum.skipped_sec),
      skip_count: sum.skip_count,
      avg_speed: sum.played_sec > 0 ? round2(sum.speed_sum / sum.played_sec) : 0,
      max_speed: round2(sum.max_speed),
      sessions: sum.sessions,
      first_watched_at: sum.first_at.toISOString(),
      last_watched_at: sum.last_at.toISOString(),
      flags,
      view_count: counts?.view_count ?? doc.view_count ?? 0,
      like_count: counts?.like_count ?? doc.like_count ?? 0,
      comment_count: counts?.comment_count ?? doc.comment_count ?? 0,
    },
  };
}

/** A person's flags over all their lines, and how many videos earned each. */
export function summarise(lines: readonly VideoLine[]) {
  const perVideo = lines.map((line) => line.flags);
  return { flags: personFlags(perVideo, sumFacts(lines.map((line) => line.facts))), counts: countFlags(perVideo) };
}

/** Videos with any watch time: a video in two languages counts once. */
export const watchedVideos = (lines: readonly VideoLine[]): number => new Set(lines.filter((line) => line.played_sec > 0).map((line) => line.key)).size;
