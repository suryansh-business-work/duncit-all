import { CHALLENGE_STATUSES } from '@modules/engagement/challenge/runtime/challenge.lifecycle';
import { LEADERBOARD_CATEGORIES } from '@modules/engagement/leaderboard/leaderboard.model';
import { consoleLink } from './links';
import { countOf, splitPeriod, type Tally } from './aggregates';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  activeTemplates,
  boardRows,
  challengeStatuses,
  completedDays,
  createdDays,
  liveChallenges,
  pointEarners,
  pointsDays,
  publishedDays,
  startedByMode,
  startedByTool,
  startedDays,
  templateNames,
  toolNames,
  topTemplates,
  type BoardRow,
  type TemplateRow,
} from './challenges.data';

/**
 * Analytics > Challenges: the challenges hosts run on their pods, who takes
 * part, which templates and tools they use, and the points the leaderboards
 * hand out.
 */

const PAGE = consoleLink('challenge', '/pod-challenges');
const LIVE = consoleLink('challenge', '/live');
const RESULTS = consoleLink('challenge', '/results');
const TEMPLATES = consoleLink('challenge', '/challenges');
const TOOLS = consoleLink('challenge', '/tools');
const BOARDS = consoleLink('challenge', '/leaderboard');
const POINTS = consoleLink('challenge', '/leaderboard/points');

const MODES = ['INDIVIDUAL', 'TEAM'] as const;

async function loadTotals(window: AnalyticsWindow) {
  const [created, started, completed, published, points] = await Promise.all([
    createdDays(window),
    startedDays(window),
    completedDays(window),
    publishedDays(window),
    pointsDays(window),
  ]);
  return {
    created: splitPeriod(created, window, countOf),
    started: splitPeriod(started, window, countOf),
    playedOut: splitPeriod(started, window, (row) => row.played_out),
    participants: splitPeriod(started, window, (row) => row.participants),
    completed: splitPeriod(completed, window, countOf),
    playMs: splitPeriod(completed, window, (row) => row.play_ms),
    published: splitPeriod(published, window, countOf),
    points: splitPeriod(points, window, (row) => row.points),
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

interface LiveCounts {
  live: number;
  templates: number;
  earners: number;
  prevEarners: number;
}

/** The mean time from start to end, in whole milliseconds. */
const playTime = (ms: number, count: number) => Math.round(mean(ms, count));

function challengeKpis(totals: Totals, counts: LiveCounts): AnalyticsKpi[] {
  const { created, started, playedOut, participants, completed, playMs, published, points } = totals;
  return [
    kpi('chl_created', created.now, created.before),
    kpi('chl_started', started.now, started.before),
    kpi('chl_completed', completed.now, completed.before, { link: RESULTS }),
    kpi('chl_completion_rate', pct(playedOut.now, started.now), pct(playedOut.before, started.before), {
      format: 'PERCENT',
    }),
    kpi('chl_participants', participants.now, participants.before),
    kpi('chl_avg_participants', mean(participants.now, started.now), mean(participants.before, started.before), {
      format: 'DECIMAL',
    }),
    kpi('chl_play_time', playTime(playMs.now, completed.now), playTime(playMs.before, completed.before), {
      format: 'DURATION',
    }),
    kpi('chl_live', counts.live, null, { link: LIVE }),
    kpi('chl_templates', counts.templates, null, { link: TEMPLATES }),
    kpi('chl_results', published.now, published.before, { link: RESULTS }),
    kpi('chl_points', points.now, points.before, { link: POINTS }),
    kpi('chl_earners', counts.earners, counts.prevEarners, { link: BOARDS }),
  ];
}

function challengeTrends(totals: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  const activity = [
    { key: 'chl_created', values: totals.created.series },
    { key: 'chl_started', values: totals.started.series },
    { key: 'chl_completed', values: totals.completed.series },
  ];
  return [
    trend('chl_activity', window, activity),
    trend('chl_taking_part', window, [{ key: 'chl_participants', values: totals.participants.series }]),
    trend('chl_ledger', window, [{ key: 'chl_points', values: totals.points.series }], 'COUNT', POINTS),
  ];
}

interface BreakdownInput {
  statuses: readonly Tally[];
  tools: readonly Tally[];
  names: ReadonlyMap<string, string>;
  modes: readonly Tally[];
  boards: readonly BoardRow[];
}

function challengeBreakdowns({ statuses, tools, names, modes, boards }: BreakdownInput): AnalyticsBreakdown[] {
  const perBoard = (valueOf: (row: BoardRow) => number) =>
    fixedSlices(LEADERBOARD_CATEGORIES, new Map(boards.map((row) => [row._id, valueOf(row)])));
  return [
    breakdown('chl_by_status', fixedSlices(CHALLENGE_STATUSES, countMap(statuses)), {
      scope: 'ALL_TIME',
      ordered: true,
    }),
    breakdown('chl_by_tool', topSlices(countMap(tools), names), { link: TOOLS }),
    breakdown('chl_by_mode', fixedSlices(MODES, countMap(modes))),
    breakdown('chl_points_by_board', perBoard((row) => row.points), { ordered: true, link: POINTS }),
    breakdown('chl_earners_by_board', perBoard((row) => row.people), { ordered: true, link: BOARDS }),
  ];
}

/** The ten templates started most in the period, with how those challenges went. */
async function templateLeaderboard(templates: readonly TemplateRow[]): Promise<AnalyticsLeaderboard> {
  const names = await templateNames(templates.map((row) => row._id));
  return {
    key: 'chl_top_templates',
    columns: [
      { key: 'chl_started', format: 'COUNT' },
      { key: 'chl_completed', format: 'COUNT' },
      { key: 'chl_completion_rate', format: 'PERCENT' },
      { key: 'chl_participants', format: 'COUNT' },
      { key: 'chl_avg_participants', format: 'DECIMAL' },
    ],
    link: TEMPLATES,
    rows: templates.map((row) => ({
      id: row._id.toHexString(),
      name: names.get(row._id.toHexString()) ?? row.name,
      caption: null,
      link: TEMPLATES,
      values: [
        row.started,
        row.played_out,
        pct(row.played_out, row.started),
        row.participants,
        mean(row.participants, row.started),
      ],
    })),
  };
}

export async function challengesAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to, prevFrom, prevTo } = window;
  const [totals, live, templates, earners, prevEarners, statuses, tools, names, modes, boards, top] = await Promise.all([
    loadTotals(window),
    liveChallenges(),
    activeTemplates(),
    pointEarners(from, to),
    pointEarners(prevFrom, prevTo),
    challengeStatuses(),
    startedByTool(from, to),
    toolNames(),
    startedByMode(from, to),
    boardRows(from, to),
    topTemplates(from, to),
  ]);
  return linkEverything(
    {
      kpis: challengeKpis(totals, { live, templates, earners, prevEarners }),
      trends: challengeTrends(totals, window),
      breakdowns: challengeBreakdowns({ statuses, tools, names, modes, boards }),
      leaderboard: await templateLeaderboard(top),
    },
    PAGE
  );
}
