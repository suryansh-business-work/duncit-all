import { FAST_SPEED, type LearningFlag } from './learning.constants';

/**
 * The one sentence a manager reads first: plain facts, never a score. The
 * wording stays in English; the figures and flags beside it are the detail.
 */
export interface VerdictFacts {
  from: string;
  to: string;
  /** Days in the period. */
  days: number;
  /** Study days in the period. */
  active_days: number;
  /** Videos with any watch time in the period. */
  videos_watched: number;
  /** Videos the person may watch. */
  videos_total: number;
  /** How many videos earned each flag. */
  flag_counts: ReadonlyMap<LearningFlag, number>;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

const PHRASES: Record<LearningFlag, (count: number) => string> = {
  skipped_ahead: (n) => `skipped ahead in ${plural(n, 'video')}`,
  sped_through: (n) => `watched faster than ${FAST_SPEED}x in ${plural(n, 'video')}`,
  mostly_hidden: (n) => `kept the tab hidden for most of ${plural(n, 'video')}`,
  mostly_muted: (n) => `kept the sound off for most of ${plural(n, 'video')}`,
  manual_tick: (n) => `ticked ${plural(n, 'video')} as done by hand`,
  too_quick: (n) => `finished ${plural(n, 'video')} in far less time than they last`,
};

const ORDER: readonly LearningFlag[] = ['skipped_ahead', 'sped_through', 'mostly_hidden', 'mostly_muted', 'manual_tick', 'too_quick'];

/** "Watched 6 of 52 videos over 3 of 3 days, no skipping." */
export function learningVerdict(facts: VerdictFacts): string {
  const period = facts.from === facts.to ? `on ${facts.from}` : `from ${facts.from} to ${facts.to}`;
  if (facts.videos_watched === 0) return `No learning activity ${period}.`;
  const head = `Watched ${facts.videos_watched} of ${plural(facts.videos_total, 'video')} over ${facts.active_days} of ${plural(facts.days, 'day')}`;
  const found = ORDER.filter((flag) => (facts.flag_counts.get(flag) ?? 0) > 0).map((flag) => PHRASES[flag](facts.flag_counts.get(flag) ?? 0));
  return found.length === 0 ? `${head}, no skipping or speeding.` : `${head}; ${found.join(', ')}.`;
}
