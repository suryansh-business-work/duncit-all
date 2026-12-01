import { countOf, splitPeriod, type PeriodTotals } from './aggregates';
import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import {
  kpi,
  linkEverything,
  pct,
  total,
  trend,
  type AnalyticsKpi,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  countWaiting,
  loadAppeals,
  loadAppealsDecided,
  loadBlocks,
  loadDeductions,
  loadDeletionsClosed,
  loadDeletionsRequested,
  loadReviewers,
  loadUnblocks,
  loadVerifications,
  loadVerificationsReviewed,
  type DecisionRow,
} from './trustSafety.data';
import {
  APPEALS,
  BLOCKS,
  DELETIONS,
  loadMixes,
  reviewerLeaderboard,
  safetyBreakdowns,
  USERS,
} from './trustSafety.sections';

/**
 * Analytics > Trust and Safety: how many members ask to leave and what came of
 * it, the account health points taken and appealed, how often members block
 * each other, and whether identity checks are cleared.
 */

const PAGE = consoleLink('legal', '/');

const PERCENT = { format: 'PERCENT' } as const;

const first = (row: DecisionRow) => row.first;
const second = (row: DecisionRow) => row.second;

/** The share of decisions that went the first way, in each period. */
const decidedRate = (yes: PeriodTotals, no: PeriodTotals): [number, number] => [
  pct(yes.now, yes.now + no.now),
  pct(yes.before, yes.before + no.before),
];

async function loadTotals(window: AnalyticsWindow) {
  const [requested, closed, deductions, appeals, decided, blocks, unblocks, submitted, reviewed] = await Promise.all([
    loadDeletionsRequested(window),
    loadDeletionsClosed(window),
    loadDeductions(window),
    loadAppeals(window),
    loadAppealsDecided(window),
    loadBlocks(window),
    loadUnblocks(window),
    loadVerifications(window),
    loadVerificationsReviewed(window),
  ]);
  return {
    requested: splitPeriod(requested, window, countOf),
    completed: splitPeriod(closed, window, first),
    calledOff: splitPeriod(closed, window, second),
    deductions: splitPeriod(deductions, window, countOf),
    appeals: splitPeriod(appeals, window, countOf),
    accepted: splitPeriod(decided, window, first),
    denied: splitPeriod(decided, window, second),
    blocks: splitPeriod(blocks, window, countOf),
    unblocks: splitPeriod(unblocks, window, countOf),
    submitted: splitPeriod(submitted, window, countOf),
    approved: splitPeriod(reviewed, window, first),
    rejected: splitPeriod(reviewed, window, second),
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

interface Waiting {
  deletions: number;
  appeals: number;
  verifications: number;
}

function safetyKpis(t: Totals, waiting: Waiting): AnalyticsKpi[] {
  const worse = { higherIsBetter: false } as const;
  const [acceptRate, acceptRateBefore] = decidedRate(t.accepted, t.denied);
  const [approveRate, approveRateBefore] = decidedRate(t.approved, t.rejected);
  return [
    kpi('tns_deletions_requested', t.requested.now, t.requested.before, { ...worse, link: DELETIONS }),
    kpi('tns_deletions_completed', t.completed.now, t.completed.before, { ...worse, link: DELETIONS }),
    kpi('tns_deletions_called_off', t.calledOff.now, t.calledOff.before, { link: DELETIONS }),
    kpi('tns_deletions_waiting', waiting.deletions, null, { ...worse, link: DELETIONS }),
    kpi('tns_deductions', t.deductions.now, t.deductions.before, { ...worse, link: USERS }),
    kpi('tns_appeals', t.appeals.now, t.appeals.before, { ...worse, link: APPEALS }),
    kpi('tns_appeal_accept_rate', acceptRate, acceptRateBefore, { ...PERCENT, link: APPEALS }),
    kpi('tns_appeals_waiting', waiting.appeals, null, { ...worse, link: APPEALS }),
    kpi('tns_blocks', t.blocks.now, t.blocks.before, { ...worse, link: BLOCKS }),
    kpi('tns_verifications', t.submitted.now, t.submitted.before, { link: USERS }),
    kpi('tns_verification_rate', approveRate, approveRateBefore, { ...PERCENT, link: USERS }),
    kpi('tns_verifications_waiting', waiting.verifications, null, { ...worse, link: USERS }),
  ];
}

function safetyTrends(t: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  return [
    trend(
      'tns_deletions',
      window,
      [
        { key: 'tns_deletions_requested', values: t.requested.series },
        { key: 'tns_deletions_completed', values: t.completed.series },
        { key: 'tns_deletions_called_off', values: t.calledOff.series },
      ],
      'COUNT',
      DELETIONS
    ),
    trend(
      'tns_health',
      window,
      [
        { key: 'tns_deductions', values: t.deductions.series },
        { key: 'tns_appeals', values: t.appeals.series },
        { key: 'tns_appeals_accepted', values: t.accepted.series },
      ],
      'COUNT',
      APPEALS
    ),
    trend(
      'tns_safety',
      window,
      [
        { key: 'tns_blocks', values: t.blocks.series },
        { key: 'tns_unblocks', values: t.unblocks.series },
        { key: 'tns_verifications', values: t.submitted.series },
      ],
      'COUNT',
      BLOCKS
    ),
  ];
}

export async function trustSafetyAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [totals, mix, [appeals, verifications], reviewers] = await Promise.all([
    loadTotals(window),
    loadMixes(window),
    countWaiting(),
    loadReviewers(window.from, window.to),
  ]);
  const deletions = total(mix.queue.map((row) => row.count));
  return linkEverything(
    {
      kpis: safetyKpis(totals, { deletions, appeals, verifications }),
      trends: safetyTrends(totals, window),
      breakdowns: safetyBreakdowns(mix),
      leaderboard: await reviewerLeaderboard(reviewers),
    },
    PAGE
  );
}
