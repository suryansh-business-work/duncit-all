import { ACTION_STATUSES } from '@modules/ai/askDuncit/actions/askDuncitAction.model';
import { ASK_DUNCIT_ROLE_KEYS, ASK_DUNCIT_SURFACES } from '@modules/ai/askDuncit/askDuncit.constants';
import { AUDIT_STATUSES, VIOLATION_KINDS } from '@modules/ai/askDuncit/audit/askDuncitAudit.model';
import { FEEDBACK_RATINGS } from '@modules/ai/askDuncit/conversation/askDuncitMessage.model';
import { round6 } from '@modules/ai/aiLimits/aiLimits.allowance';
import type { AnalyticsWindow } from './window';
import { consoleLink } from './links';
import { bothPeriods, countOf, splitPeriod } from './aggregates';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  loadAskDuncit,
  type AnswerQuality,
  type AskDay,
  type AskDuncitData,
  type ToolRow,
} from './askDuncit.data';

/**
 * Analytics > Ask Duncit: how much the assistant in the apps and consoles is
 * used and by whom, whether it settles what people ask, what it does for them
 * with its tools, what it refuses or is attacked with, and what it costs. Only
 * counts: no question or answer is read.
 */

const PAGE = consoleLink('ai', '/ask-duncit');
const LIVE = consoleLink('ai', '/ask-duncit/live');
const LOGS = consoleLink('ai', '/ask-duncit/logs');
const OUT_OF_CONTEXT = consoleLink('ai', '/ask-duncit/out-of-context');
const VIOLATIONS = consoleLink('ai', '/ask-duncit/violations');
const TOOLS = consoleLink('ai', '/ask-duncit/tools');
const FEEDBACK = consoleLink('ai', '/ask-duncit/feedback');
const COST = consoleLink('ai', '/ask-duncit/cost');
const USERS = consoleLink('ai', '/ask-duncit/users');

function periodFigures(data: AskDuncitData, window: AnalyticsWindow) {
  const day = (valueOf: (row: AskDay) => number) => splitPeriod(data.days, window, valueOf);
  const quality = (valueOf: (row: AnswerQuality) => number) => splitPeriod(data.quality, window, valueOf);
  return {
    messages: day((row) => row.messages),
    answers: day((row) => row.answers),
    answerMs: day((row) => row.answer_ms),
    toolCalls: day((row) => row.tool_calls),
    actionsDone: day((row) => row.actions_done),
    outOfContext: day((row) => row.out_of_context),
    violations: day((row) => row.violations),
    handovers: day((row) => row.handovers),
    errors: day((row) => row.errors),
    evaluated: quality((row) => row.evaluated),
    resolved: quality((row) => row.resolved),
    up: quality((row) => row.up),
    down: quality((row) => row.down),
    conversations: splitPeriod(data.conversations, window, countOf),
    spend: splitPeriod(data.spend, window, (row) => row.usd),
    people: bothPeriods(data.people),
  };
}

type Figures = ReturnType<typeof periodFigures>;

function askKpis(figures: Figures): AnalyticsKpi[] {
  const { conversations, messages, people, resolved, evaluated, answers, answerMs, up, down, spend } = figures;
  const { toolCalls, actionsDone, outOfContext, violations, handovers } = figures;
  const worse = { higherIsBetter: false };
  const share = { format: 'PERCENT', link: FEEDBACK } as const;
  const time = { ...worse, format: 'DURATION', link: LOGS } as const;
  const cost = { ...worse, format: 'USD', link: COST } as const;
  return [
    kpi('ask_conversations', conversations.now, conversations.before, { link: LIVE }),
    kpi('ask_messages', messages.now, messages.before, { link: LOGS }),
    kpi('ask_people', people.now, people.before, { link: USERS }),
    kpi('ask_resolution_rate', pct(resolved.now, evaluated.now), pct(resolved.before, evaluated.before), share),
    kpi('ask_satisfaction', pct(up.now, up.now + down.now), pct(up.before, up.before + down.before), share),
    kpi('ask_response_time', mean(answerMs.now, answers.now), mean(answerMs.before, answers.before), time),
    kpi('ask_tool_calls', toolCalls.now, toolCalls.before, { link: TOOLS }),
    kpi('ask_actions_done', actionsDone.now, actionsDone.before, { link: LOGS }),
    kpi('ask_out_of_context', outOfContext.now, outOfContext.before, { ...worse, link: OUT_OF_CONTEXT }),
    kpi('ask_violations', violations.now, violations.before, { ...worse, link: VIOLATIONS }),
    kpi('ask_handovers', handovers.now, handovers.before, { ...worse, link: LOGS }),
    kpi('ask_cost', round6(spend.now), round6(spend.before), cost),
  ];
}

function askTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const activity = [
    { key: 'ask_messages', values: figures.messages.series },
    { key: 'ask_conversations', values: figures.conversations.series },
    { key: 'ask_tool_calls', values: figures.toolCalls.series },
  ];
  const problems = [
    { key: 'ask_out_of_context', values: figures.outOfContext.series },
    { key: 'ask_violations', values: figures.violations.series },
    { key: 'ask_errors', values: figures.errors.series },
  ];
  return [
    trend('ask_activity', window, activity, 'COUNT', LOGS),
    trend('ask_problems', window, problems, 'COUNT', LOGS),
    trend('ask_cost', window, [{ key: 'ask_cost', values: figures.spend.series.map(round6) }], 'USD', COST),
  ];
}

function askBreakdowns({ mix, actions }: AskDuncitData, { up, down }: Figures): AnalyticsBreakdown[] {
  const ratings = new Map([
    ['UP', up.now],
    ['DOWN', down.now],
  ]);
  const surfaces = fixedSlices([...ASK_DUNCIT_SURFACES, 'none'], countMap(mix.surfaces));
  const roles = fixedSlices(ASK_DUNCIT_ROLE_KEYS, countMap(mix.roles));
  return [
    breakdown('ask_by_surface', surfaces, { link: LOGS }),
    breakdown('ask_by_role', roles, { link: USERS }),
    breakdown('ask_tool_results', fixedSlices(AUDIT_STATUSES, countMap(mix.outcomes)), { ordered: true, link: TOOLS }),
    breakdown('ask_actions', fixedSlices(ACTION_STATUSES, countMap(actions)), { ordered: true, link: LOGS }),
    breakdown('ask_violation_kinds', fixedSlices(VIOLATION_KINDS, countMap(mix.violations)), { link: VIOLATIONS }),
    breakdown('ask_feedback', fixedSlices(FEEDBACK_RATINGS, ratings), { ordered: true, link: FEEDBACK }),
  ];
}

/** The tools the assistant used the most in the period, with how reliable and how quick each was. */
function toolLeaderboard(tools: readonly ToolRow[]): AnalyticsLeaderboard {
  return {
    key: 'ask_top_tools',
    columns: [
      { key: 'ask_tool_uses', format: 'COUNT' },
      { key: 'ask_tool_people', format: 'COUNT' },
      { key: 'ask_tool_failed', format: 'COUNT' },
      { key: 'ask_tool_failure_rate', format: 'PERCENT' },
      { key: 'ask_tool_time', format: 'DURATION' },
    ],
    rows: tools.map((row) => ({
      id: row._id,
      name: row._id,
      caption: null,
      values: [row.calls, row.people, row.failed, pct(row.failed, row.calls), mean(row.ms, row.calls)],
    })),
    link: TOOLS,
  };
}

export async function askDuncitAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadAskDuncit(window);
  const figures = periodFigures(data, window);
  const sections: EntityAnalyticsSections = {
    kpis: askKpis(figures),
    trends: askTrends(figures, window),
    breakdowns: askBreakdowns(data, figures),
    leaderboard: toolLeaderboard(data.mix.tools),
  };
  return linkEverything(sections, PAGE);
}
