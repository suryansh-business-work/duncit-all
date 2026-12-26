import type { BoostAnalysis, BoostFigures, BoostGoal, BoostNote, BoostSegment, BoostViewStatus, SegmentKind } from './boost.types';

/**
 * Is this ad doing well, why, and what to do next. Plain rules over Meta's own
 * figures, so every verdict can be traced to a number.
 *
 * The money marks are rupee marks, so they are only applied to a rupee ad
 * account; the rates (CTR, frequency) hold in any currency.
 */
export const MARKS = {
  /** Below this many showings a rate says nothing yet. */
  minImpressions: 1000,
  /** A group or placement needs this many before it can be called the best. */
  minSegmentImpressions: 200,
  /** Seen this often by one person, an ad starts to tire them. */
  maxFrequency: 3,
  goodCtr: 1,
  poorCtr: 0.5,
  /** Rupees for one link click. */
  goodCostPerClick: 10,
  poorCostPerClick: 25,
  /** Rupees to reach 1,000 people. */
  goodCostPerThousandReached: 80,
  poorCostPerThousandReached: 200,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AnalysedBoost {
  status: BoostViewStatus;
  goal: BoostGoal;
  currency: string;
  daily_budget: number;
  activated_at: Date | null;
  delivery_status: string;
  review_feedback: string;
  metrics: BoostFigures | null;
  segments: BoostSegment[];
}

type Grade = -1 | 0 | 1;

const note = (code: string, value: string | number = ''): BoostNote => ({ code, value: String(value) });
const round = (value: number) => Math.round(value * 100) / 100;

/** A figure against its two marks: 1 good, -1 poor, 0 between. `lowerIsBetter` turns the comparison round for costs. */
function grade(value: number, good: number, poor: number, lowerIsBetter: boolean): Grade {
  const sign = lowerIsBetter ? -1 : 1;
  if (sign * (value - good) >= 0) return 1;
  return sign * (value - poor) < 0 ? -1 : 0;
}

const REASONS: Record<Grade, string> = { 1: 'GOOD', 0: 'AVERAGE', [-1]: 'POOR' };

function judged(name: string, value: number, mark: Grade): { grade: Grade; reason: BoostNote } {
  return { grade: mark, reason: note(`${name}_${REASONS[mark]}`, round(value)) };
}

function trafficGrades(boost: AnalysedBoost, m: BoostFigures) {
  const ctr = (m.link_clicks / m.impressions) * 100;
  const out = [judged('CTR', ctr, grade(ctr, MARKS.goodCtr, MARKS.poorCtr, false))];
  if (boost.currency === 'INR' && m.link_clicks > 0) {
    const cost = m.spend / m.link_clicks;
    out.push(judged('CLICK_COST', cost, grade(cost, MARKS.goodCostPerClick, MARKS.poorCostPerClick, true)));
  }
  return out;
}

function reachGrades(boost: AnalysedBoost, m: BoostFigures) {
  if (boost.currency !== 'INR' || m.reach === 0) return [];
  const cost = (m.spend / m.reach) * 1000;
  return [judged('REACH_COST', cost, grade(cost, MARKS.goodCostPerThousandReached, MARKS.poorCostPerThousandReached, true))];
}

/** The group or placement that got one result (a click, or a person reached) for the least money. */
function best(boost: AnalysedBoost, kind: SegmentKind): BoostSegment | undefined {
  const results = (segment: BoostSegment) => (boost.goal === 'TRAFFIC' ? segment.link_clicks : segment.reach);
  return boost.segments
    .filter((s) => s.kind === kind && s.impressions >= MARKS.minSegmentImpressions && results(s) > 0)
    .sort((a, b) => a.spend / results(a) - b.spend / results(b))[0];
}

/** Running a day and not spending half its budget: too few people to show it to. */
function underDelivering(boost: AnalysedBoost, m: BoostFigures, since: Date, now: Date): boolean {
  if (boost.status !== 'ACTIVE') return false;
  const days = Math.floor((now.getTime() - since.getTime()) / DAY_MS);
  return days >= 1 && m.spend < boost.daily_budget * days * 0.5;
}

const NEXT_STEP = { GOOD: 'KEEP_RUNNING', AVERAGE: 'TRY_NEW_CREATIVE', POOR: 'PAUSE_AND_CHANGE' } as const;

/** What can be said before there are figures worth judging. */
function early(boost: AnalysedBoost, now: Date): BoostAnalysis | null {
  if (boost.delivery_status === 'DISAPPROVED') {
    return { verdict: 'REJECTED', reasons: [note('REVIEW_REJECTED', boost.review_feedback)], suggestions: [note('FIX_AND_RESUBMIT')] };
  }
  if (!boost.activated_at) {
    // A boost that failed or is still being made has nothing to start.
    return { verdict: 'NOT_STARTED', reasons: [], suggestions: boost.status === 'PAUSED' ? [note('START_WHEN_READY')] : [] };
  }
  if (boost.delivery_status === 'PENDING_REVIEW') return { verdict: 'IN_REVIEW', reasons: [], suggestions: [note('WAIT_FOR_REVIEW')] };
  const m = boost.metrics;
  if (m && underDelivering(boost, m, boost.activated_at, now)) {
    return { verdict: 'POOR', reasons: [note('UNDER_DELIVERY', round(m.spend))], suggestions: [note('WIDEN_AUDIENCE')] };
  }
  if (!m || m.impressions < MARKS.minImpressions) {
    // Waiting only helps a boost that is still running.
    const next = boost.status === 'ACTIVE' ? [note('WAIT_A_DAY')] : [];
    return { verdict: 'TOO_EARLY', reasons: [note('NEEDS_MORE_DATA', MARKS.minImpressions)], suggestions: next };
  }
  return null;
}

const verdictFor = (score: number) => {
  if (score === 0) return 'AVERAGE';
  return score > 0 ? 'GOOD' : 'POOR';
};

export function analyseBoost(boost: AnalysedBoost, now = new Date()): BoostAnalysis {
  const before = early(boost, now);
  if (before) return before;
  const m = boost.metrics as BoostFigures;
  const grades = boost.goal === 'TRAFFIC' ? trafficGrades(boost, m) : reachGrades(boost, m);
  const tired = m.frequency > MARKS.maxFrequency;
  const score = grades.reduce((sum, one) => sum + one.grade, 0) - (tired ? 1 : 0);
  const verdict = verdictFor(score);
  const reasons = grades.map((one) => one.reason);
  const suggestions = [note(NEXT_STEP[verdict])];
  if (tired) {
    reasons.push(note('SEEN_TOO_OFTEN', round(m.frequency)));
    suggestions.push(note('WIDEN_AUDIENCE'));
  }
  const audience = best(boost, 'AUDIENCE');
  if (audience) suggestions.push(note('BEST_AUDIENCE', audience.label));
  const placement = best(boost, 'PLACEMENT');
  if (placement) suggestions.push(note('BEST_PLACEMENT', placement.label));
  return { verdict, reasons, suggestions };
}
