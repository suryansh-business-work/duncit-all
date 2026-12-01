/**
 * Analytics `ASK_DUNCIT` against a real database: questions, people and
 * conversations by period, how many answers settled the question, how tool
 * calls and proposed changes ended, what was refused, and what it all cost. The
 * AI calls of other features never reach the cost.
 */
import { Types } from 'mongoose';
import { AskDuncitActionModel } from '@modules/ai/askDuncit/actions/askDuncitAction.model';
import { AskDuncitAuditModel } from '@modules/ai/askDuncit/audit/askDuncitAudit.model';
import { AskDuncitConversationModel } from '@modules/ai/askDuncit/conversation/askDuncitConversation.model';
import { AskDuncitMessageModel } from '@modules/ai/askDuncit/conversation/askDuncitMessage.model';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { askDuncitAnalytics } from '../../entity/askDuncit.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const audit = (type: string, at: Date, over: object = {}) => ({
  type,
  status: 'OK',
  user_id: 'asha',
  role_key: 'MEMBER',
  surface: 'MWEB',
  tool: '',
  violation_kind: null,
  latency_ms: 0,
  query: 'SECRET QUESTION',
  hash: 'h',
  created_at: at,
  ...over,
});

const answer = (at: Date, over: object = {}) => ({
  conversation_id: new Types.ObjectId(),
  user_id: 'asha',
  role: 'assistant',
  resolved: null,
  feedback: null,
  created_at: at,
  ...over,
});

const conversation = (at: Date, over: object = {}) => ({ user_id: 'asha', role_key: 'MEMBER', created_at: at, ...over });

const action = (status: string, at: Date) => ({
  user_id: 'asha',
  conversation_id: new Types.ObjectId(),
  role_key: 'MEMBER',
  tool: 'pods_leave',
  status,
  expires_at: at,
  created_at: at,
});

const aiCall = (module: string, usd: number, at: Date) => ({ task: 't', module, status: 'SUCCESS', cost_usd: usd, created_at: at });

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((item) => item.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === key)
    ?.values.reduce((sum, value) => sum + value, 0);

async function seed() {
  await AskDuncitAuditModel.collection.insertMany([
    audit('QUERY', ago(1)),
    audit('QUERY', ago(2), { surface: 'NATIVE', role_key: 'HOST' }),
    audit('QUERY', ago(2), { user_id: 'ravi', surface: 'PORTAL', role_key: 'STAFF' }),
    // A question that was blocked is still one somebody asked.
    audit('QUERY', ago(3), { user_id: 'mallory', surface: '', status: 'BLOCKED' }),
    audit('QUERY', ago(3), { user_id: null }),
    audit('RESPONSE', ago(1), { latency_ms: 1000 }),
    audit('RESPONSE', ago(2), { latency_ms: 3000 }),
    audit('TOOL_CALL', ago(1), { tool: 'my_bookings', latency_ms: 100 }),
    audit('TOOL_CALL', ago(1), { tool: 'my_bookings', latency_ms: 300, user_id: 'ravi' }),
    audit('TOOL_CALL', ago(2), { tool: 'my_bookings', latency_ms: 200, status: 'FAILED' }),
    audit('TOOL_CALL', ago(2), { tool: 'pods_search', status: 'DENIED', latency_ms: 50 }),
    audit('TOOL_CALL', ago(2), { tool: 'clubs_search', latency_ms: 50 }),
    audit('ACTION_EXECUTED', ago(1)),
    audit('OUT_OF_CONTEXT', ago(4)),
    audit('OUT_OF_CONTEXT', ago(5)),
    audit('VIOLATION', ago(3), { violation_kind: 'PROMPT_INJECTION', user_id: 'mallory' }),
    audit('VIOLATION', ago(3), { violation_kind: 'RATE_LIMIT' }),
    audit('VIOLATION', ago(3), { violation_kind: 'RATE_LIMIT' }),
    audit('HANDOVER', ago(6)),
    audit('ERROR', ago(7), { status: 'FAILED' }),
    // Not something the page counts.
    audit('SETTINGS_CHANGED', ago(1)),
    // The previous period, and one before it.
    audit('QUERY', ago(40)),
    audit('QUERY', ago(41)),
    audit('RESPONSE', ago(40), { latency_ms: 4000 }),
    audit('TOOL_CALL', ago(40), { tool: 'my_bookings' }),
    audit('VIOLATION', ago(40), { violation_kind: 'FILE_INJECTION' }),
    audit('QUERY', ago(70), { user_id: 'old' }),
  ]);
  await AskDuncitConversationModel.collection.insertMany([
    conversation(ago(1)),
    conversation(ago(2), { role_key: 'STAFF' }),
    // Hidden from the person's own history; it was still started.
    conversation(ago(3), { deleted_at: ago(1) }),
    conversation(ago(40)),
    conversation(ago(70)),
  ]);
  await AskDuncitMessageModel.collection.insertMany([
    answer(ago(1), { resolved: true, feedback: { rating: 'UP' } }),
    answer(ago(2), { resolved: true, feedback: { rating: 'UP' } }),
    answer(ago(2), { resolved: false, feedback: { rating: 'DOWN' } }),
    // Never checked and never rated.
    answer(ago(3)),
    // The person's own message is not an answer.
    answer(ago(3), { role: 'user', resolved: false, feedback: { rating: 'DOWN' } }),
    answer(ago(40), { resolved: false, feedback: { rating: 'DOWN' } }),
    answer(ago(70), { resolved: true, feedback: { rating: 'UP' } }),
  ]);
  await AskDuncitActionModel.collection.insertMany([
    action('EXECUTED', ago(1)),
    action('EXECUTED', ago(2)),
    action('REJECTED', ago(2)),
    action('PENDING', ago(1)),
    action('FAILED', ago(40)),
  ]);
  await OpenAiUsageLogModel.collection.insertMany([
    aiCall('Ask Duncit', 0.02, ago(1)),
    aiCall('Ask Duncit', 0.005, ago(2)),
    aiCall('Ask Duncit', 0.5, ago(40)),
    aiCall('Ask Bot', 9, ago(1)),
  ]);
}

describe('askDuncitAnalytics', () => {
  it('counts conversations, questions and people, with the previous period beside them', async () => {
    await seed();
    const page = await askDuncitAnalytics(window);

    expect(kpi(page, 'ask_conversations')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'ask_messages')).toMatchObject({ value: 5, previous: 2 });
    // Three named people; a question with nobody behind it names no one.
    expect(kpi(page, 'ask_people')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'ask_tool_calls')).toMatchObject({ value: 5, previous: 1 });
    expect(kpi(page, 'ask_actions_done')).toMatchObject({ value: 1, previous: 0 });
    expect(kpi(page, 'ask_handovers')).toMatchObject({ value: 1, previous: 0, higher_is_better: false });
    expect(kpi(page, 'ask_out_of_context')).toMatchObject({ value: 2, previous: 0, higher_is_better: false });
    expect(kpi(page, 'ask_violations')).toMatchObject({ value: 3, previous: 1, higher_is_better: false });
    expect(series(page, 'ask_activity', 'ask_messages')).toBe(5);
    expect(series(page, 'ask_activity', 'ask_conversations')).toBe(3);
    expect(series(page, 'ask_activity', 'ask_tool_calls')).toBe(5);
    expect(series(page, 'ask_problems', 'ask_out_of_context')).toBe(2);
    expect(series(page, 'ask_problems', 'ask_violations')).toBe(3);
    expect(series(page, 'ask_problems', 'ask_errors')).toBe(1);
  });

  it('rates only the answers that were checked or rated', async () => {
    await seed();
    const page = await askDuncitAnalytics(window);

    expect(kpi(page, 'ask_resolution_rate')).toMatchObject({ value: 66.7, previous: 0, format: 'PERCENT' });
    expect(kpi(page, 'ask_satisfaction')).toMatchObject({ value: 66.7, previous: 0, format: 'PERCENT' });
    expect(kpi(page, 'ask_response_time')).toMatchObject({ value: 2000, previous: 4000, format: 'DURATION' });
    expect(slices(page, 'ask_feedback')).toEqual({ UP: 2, DOWN: 1 });
  });

  it('prices only Ask Duncit’s own AI calls', async () => {
    await seed();
    const page = await askDuncitAnalytics(window);

    expect(kpi(page, 'ask_cost')).toMatchObject({ value: 0.025, previous: 0.5, format: 'USD', higher_is_better: false });
    expect(series(page, 'ask_cost', 'ask_cost')).toBeCloseTo(0.025, 6);
  });

  it('splits questions by place and role, tool calls and changes by outcome, violations by kind', async () => {
    await seed();
    const page = await askDuncitAnalytics(window);

    expect(slices(page, 'ask_by_surface')).toEqual({ MWEB: 2, NATIVE: 1, PORTAL: 1, none: 1 });
    expect(slices(page, 'ask_by_role')).toMatchObject({ MEMBER: 3, HOST: 1, STAFF: 1, VENUE_OWNER: 0 });
    expect(slices(page, 'ask_tool_results')).toEqual({ OK: 3, FAILED: 1, BLOCKED: 0, DENIED: 1 });
    expect(slices(page, 'ask_actions')).toMatchObject({ EXECUTED: 2, REJECTED: 1, PENDING: 1, FAILED: 0 });
    expect(slices(page, 'ask_violation_kinds')).toMatchObject({ PROMPT_INJECTION: 1, RATE_LIMIT: 2, FILE_INJECTION: 0 });
  });

  it('ranks tools by calls, then by name, with how often each failed and how long it took', async () => {
    await seed();
    const page = await askDuncitAnalytics(window);

    expect(page.leaderboard?.rows.map((row) => [row.name, ...row.values])).toEqual([
      ['my_bookings', 3, 2, 1, 33.3, 200],
      ['clubs_search', 1, 1, 0, 0, 50],
      ['pods_search', 1, 1, 1, 100, 50],
    ]);
  });

  it('compares with the same dates a year earlier when asked to', async () => {
    await AskDuncitAuditModel.collection.insertMany([
      audit('QUERY', ago(1)),
      audit('QUERY', ago(40)),
      audit('QUERY', ago(370)),
      audit('QUERY', ago(371), { user_id: 'ravi' }),
    ]);
    const page = await askDuncitAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));

    expect(kpi(page, 'ask_messages')).toMatchObject({ value: 1, previous: 2 });
    expect(kpi(page, 'ask_people')).toMatchObject({ value: 1, previous: 2 });
  });

  it('links every widget to the AI portal and carries no text anybody typed', async () => {
    await seed();
    const page = await askDuncitAnalytics(window);
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];

    expect(page.link).toEqual({ surface: 'ai', path: '/ask-duncit' });
    expect(kpi(page, 'ask_violations')?.link).toEqual({ surface: 'ai', path: '/ask-duncit/violations' });
    expect(kpi(page, 'ask_cost')?.link).toEqual({ surface: 'ai', path: '/ask-duncit/cost' });
    expect(widgets.every((item) => item?.link)).toBe(true);
    expect(JSON.stringify(page)).not.toContain('SECRET QUESTION');
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await askDuncitAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(Array.from({ length: 12 }, () => 0));
    expect(page.kpis.map((item) => item.previous)).toEqual(Array.from({ length: 12 }, () => 0));
    expect(page.trends.every((item) => item.series.every((line) => line.values.every((value) => value === 0)))).toBe(true);
    expect(page.breakdowns.every((item) => item.slices.every((slice) => slice.value === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
