import {
  FLAG_MIN_SAMPLE_SEC,
  MAJORITY_SHARE,
  SKIPPED_SHARE,
  TOO_QUICK_SHARE,
  type LearningFlag,
} from './learning.constants';

/**
 * Integrity flags: plain facts about how a video was watched, never a score.
 * One person and one video, or a person's whole period summed.
 */
export interface FlagFacts {
  /** Length of the video, or the summed length of the videos watched. */
  duration_sec: number;
  watch_seconds: number;
  wall_seconds: number;
  fast_seconds: number;
  hidden_seconds: number;
  muted_seconds: number;
  skipped_sec: number;
}

/** What only a single completed video can say. */
export interface CompletionFacts {
  /** It was completed within the period judged. */
  completed_here: boolean;
  completed_manual: boolean;
  /** Clock time spent on it in total, over every day. */
  total_wall_seconds: number;
  duration_sec: number;
}

const over = (part: number, whole: number, share: number) => whole >= FLAG_MIN_SAMPLE_SEC && part / whole > share;

/** The flags that are shares of what was watched. */
export function shareFlags(facts: FlagFacts): LearningFlag[] {
  const flags: LearningFlag[] = [];
  if (facts.duration_sec > 0 && facts.skipped_sec > facts.duration_sec * SKIPPED_SHARE) flags.push('skipped_ahead');
  if (over(facts.fast_seconds, facts.watch_seconds, MAJORITY_SHARE)) flags.push('sped_through');
  if (over(facts.hidden_seconds, facts.wall_seconds, MAJORITY_SHARE)) flags.push('mostly_hidden');
  if (over(facts.muted_seconds, facts.wall_seconds, MAJORITY_SHARE)) flags.push('mostly_muted');
  return flags;
}

/** manual_tick and too_quick: what a completion says about itself. */
export function completionFlags(facts: CompletionFacts): LearningFlag[] {
  if (!facts.completed_here) return [];
  if (facts.completed_manual) return ['manual_tick'];
  return facts.duration_sec > 0 && facts.total_wall_seconds < facts.duration_sec * TOO_QUICK_SHARE ? ['too_quick'] : [];
}

/** Every flag one video earned, in the order the contract lists them. */
export function videoFlags(facts: FlagFacts, completion: CompletionFacts): LearningFlag[] {
  return [...shareFlags(facts), ...completionFlags(completion)];
}

export const ZERO_FACTS: FlagFacts = {
  duration_sec: 0,
  watch_seconds: 0,
  wall_seconds: 0,
  fast_seconds: 0,
  hidden_seconds: 0,
  muted_seconds: 0,
  skipped_sec: 0,
};

/** Adds up several videos' facts. */
export const sumFacts = (list: readonly FlagFacts[]): FlagFacts =>
  list.reduce<FlagFacts>(
    (sum, item) => ({
      duration_sec: sum.duration_sec + item.duration_sec,
      watch_seconds: sum.watch_seconds + item.watch_seconds,
      wall_seconds: sum.wall_seconds + item.wall_seconds,
      fast_seconds: sum.fast_seconds + item.fast_seconds,
      hidden_seconds: sum.hidden_seconds + item.hidden_seconds,
      muted_seconds: sum.muted_seconds + item.muted_seconds,
      skipped_sec: sum.skipped_sec + item.skipped_sec,
    }),
    ZERO_FACTS
  );

/** Counts how many videos earned each flag. */
export function countFlags(perVideo: readonly (readonly LearningFlag[])[]): Map<LearningFlag, number> {
  const counts = new Map<LearningFlag, number>();
  for (const flags of perVideo) for (const flag of flags) counts.set(flag, (counts.get(flag) ?? 0) + 1);
  return counts;
}

/**
 * A person's flags: the share rules over everything they watched, and any
 * completion that was a manual tick or came much too quickly.
 */
export function personFlags(perVideoFlags: readonly (readonly LearningFlag[])[], summed: FlagFacts): LearningFlag[] {
  const counts = countFlags(perVideoFlags);
  const fromShares = shareFlags(summed);
  const fromCompletions = (['manual_tick', 'too_quick'] as const).filter((flag) => counts.has(flag));
  return [...fromShares, ...fromCompletions];
}
