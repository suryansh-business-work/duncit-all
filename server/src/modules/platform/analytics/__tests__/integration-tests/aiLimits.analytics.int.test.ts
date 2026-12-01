/**
 * Analytics `AI_LIMITS` against a real database: calls refused before they were
 * sent, limits that ran out, where everybody's limit stands now, requests for
 * more usage and their answers, what each app spends, and the calls people's
 * own AI apps made. Duncit's own agents' tool calls are not among those.
 */
import { Types } from 'mongoose';
import {
  AiLimitRequestModel,
  AiLimitRuleModel,
  AiUsageCounterModel,
} from '@modules/ai/aiLimits/aiLimits.model';
import { periodKey } from '@modules/ai/aiLimits/aiLimits.period';
import { clearAiLimitSettingsCache } from '@modules/ai/aiLimits/aiLimits.settings';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { McpToolCallModel } from '@microservices/mcp/usage/usage.model';
import { aiLimitsAnalytics } from '../../entity/aiLimits.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);
const [NEAR, OVER, BLOCKED, FINE, VIP, IDLE] = Array.from({ length: 6 }, () => new Types.ObjectId().toHexString());

interface Call {
  at: Date;
  status?: string;
  user?: string;
  app?: string;
  channel?: string;
  usd?: number;
}

const insertCalls = (calls: Call[]) =>
  OpenAiUsageLogModel.collection.insertMany(
    calls.map((call) => ({
      task: 'ask_duncit.chat',
      status: call.status ?? 'SUCCESS',
      cost_usd: call.usd ?? 0,
      ...(call.user ? { user_id: call.user } : {}),
      ...(call.app === undefined ? {} : { app: call.app }),
      ...(call.channel === undefined ? {} : { channel: call.channel }),
      created_at: call.at,
    }))
  );

const counter = (scope: string, key: string, over: object = {}) => ({
  scope,
  key,
  period: periodKey('MONTH', NOW),
  cost_usd: 0,
  tokens: 0,
  calls: 1,
  blocked_calls: 0,
  reached_at: null,
  last_at: NOW,
  updated_at: NOW,
  ...over,
});

const rule = (scope: string, key: string, over: object) => ({
  scope,
  key,
  limit_usd: null,
  limit_tokens: null,
  unlimited: false,
  blocked: false,
  bonus_usd: 0,
  bonus_period: '',
  ...over,
});

const request = (status: string, created: Date, over: object = {}) => ({
  user_id: new Types.ObjectId().toHexString(),
  scope: 'USER',
  key: 'k',
  requested_usd: 10,
  reason: 'More answers for the launch',
  status,
  granted_usd: null,
  decided_at: null,
  created_at: created,
  ...over,
});

const toolCall = (client: string, at: Date, connected = true) => ({
  user_id: new Types.ObjectId(),
  connection_id: connected ? new Types.ObjectId() : null,
  client_name: client,
  endpoint: 'gateway',
  tool: 'pods_list',
  category: 'pods',
  kind: 'QUERY',
  risk: 'READ',
  status: 'OK',
  duration_ms: 10,
  created_at: at,
});

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((item) => item.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === key)
    ?.values.reduce((sum, value) => sum + value, 0);

async function seed() {
  await insertCalls([
    { at: ago(1), user: FINE, app: 'crm', channel: 'PORTAL', usd: 1.25 },
    { at: ago(2), user: NEAR, app: 'crm', channel: 'PORTAL', usd: 0.5 },
    { at: ago(2), user: FINE, app: 'mweb', channel: 'MWEB', usd: 2 },
    { at: ago(3), app: 'system', channel: 'SYSTEM', usd: 0.25, status: 'FAILED' },
    // From before the app and the channel were kept: spend nobody can place.
    { at: ago(3), usd: 0.1 },
    { at: ago(4), user: OVER, app: 'crm', channel: 'PORTAL', status: 'SKIPPED' },
    { at: ago(4), user: OVER, app: 'mweb', channel: 'MWEB', status: 'SKIPPED' },
    { at: ago(5), user: BLOCKED, app: 'crm', channel: 'PORTAL', status: 'SKIPPED' },
    // A background job has nobody behind it.
    { at: ago(5), user: '', app: 'system', channel: 'SYSTEM', status: 'SKIPPED' },
    { at: ago(5), app: '', channel: '', status: 'SKIPPED' },
    // The previous period, and one before it.
    { at: ago(40), user: OVER, app: 'crm', channel: 'PORTAL', status: 'SKIPPED' },
    { at: ago(41), user: FINE, app: 'crm', channel: 'PORTAL', usd: 9 },
    { at: ago(70), user: FINE, app: 'crm', channel: 'PORTAL', status: 'SKIPPED' },
  ]);
  await AiUsageCounterModel.collection.insertMany([
    counter('USER', NEAR, { cost_usd: 4.2 }),
    counter('USER', OVER, { cost_usd: 5, blocked_calls: 3, reached_at: ago(2) }),
    counter('USER', BLOCKED, { cost_usd: 1, blocked_calls: 1 }),
    counter('USER', FINE, { cost_usd: 1 }),
    counter('USER', VIP, { cost_usd: 900 }),
    counter('CHANNEL', 'MWEB', { cost_usd: 2.5 }),
    counter('CHANNEL', 'PORTAL', { cost_usd: 6, blocked_calls: 2, reached_at: ago(1) }),
    counter('APP', 'crm', { cost_usd: 5, blocked_calls: 4 }),
    // An earlier limit period: its refusals are not "now", its moment still happened.
    counter('USER', OVER, { period: '2020-01', blocked_calls: 50, reached_at: ago(40), updated_at: ago(39) }),
    counter('USER', FINE, { period: '2019-01', reached_at: ago(100), updated_at: ago(99) }),
  ]);
  await AiLimitRuleModel.collection.insertMany([
    rule('USER', BLOCKED, { blocked: true }),
    rule('USER', VIP, { unlimited: true }),
    // Somebody with a limit of their own who has not used AI yet.
    rule('USER', IDLE, { limit_usd: 20 }),
    rule('CHANNEL', 'SYSTEM', { limit_tokens: 1000 }),
    rule('CHANNEL', 'NATIVE', { unlimited: true }),
    rule('APP', 'crm', { limit_usd: 20 }),
  ]);
  await AiLimitRequestModel.collection.insertMany([
    request('PENDING', ago(1)),
    request('APPROVED', ago(3), { granted_usd: 10, decided_at: ago(2) }),
    request('APPROVED', ago(10), { granted_usd: 2.5, decided_at: ago(9) }),
    request('REJECTED', ago(6), { decided_at: ago(5) }),
    // Filed before the period and answered in it.
    request('REJECTED', ago(31), { decided_at: ago(8) }),
    request('APPROVED', ago(45), { granted_usd: 4, decided_at: ago(44) }),
    request('APPROVED', ago(95), { granted_usd: 99, decided_at: ago(94) }),
  ]);
  await McpToolCallModel.collection.insertMany([
    toolCall('Claude', ago(1)),
    toolCall('Claude', ago(2)),
    toolCall('ChatGPT', ago(2)),
    // Ask Duncit runs the same tools in-house, on Duncit's own tokens.
    toolCall('Ask Duncit', ago(2), false),
    toolCall('Claude', ago(40)),
    toolCall('Claude', ago(80)),
  ]);
}

beforeEach(() => clearAiLimitSettingsCache());

describe('aiLimitsAnalytics', () => {
  it('counts refused calls, the people behind them and the limits that ran out, with the previous period beside them', async () => {
    await seed();
    const page = await aiLimitsAnalytics(window);

    expect(kpi(page, 'lim_refused')).toMatchObject({ value: 5, previous: 1, higher_is_better: false });
    expect(kpi(page, 'lim_refused_people')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'lim_limits_reached')).toMatchObject({ value: 2, previous: 1 });
    expect(series(page, 'lim_refusals', 'lim_refused')).toBe(5);
    expect(series(page, 'lim_refusals', 'lim_limits_reached')).toBe(2);
    expect(slices(page, 'lim_refused_by_app')).toEqual({ crm: 2, mweb: 1, system: 1, none: 1 });
    expect(page.breakdowns.find((item) => item.key === 'lim_refused_by_app')?.slices).toContainEqual({
      key: 'system',
      label: 'Background work',
      value: 1,
    });
    expect(page.breakdowns.find((item) => item.key === 'lim_refused_by_app')?.slices).toContainEqual({
      key: 'none',
      label: null,
      value: 1,
    });
  });

  it('says where every limit stands now, as the console counts it', async () => {
    await seed();
    const page = await aiLimitsAnalytics(window);

    // Two channel refusals, three and one of people, four of an app; an earlier limit period's are over.
    expect(kpi(page, 'lim_blocked_now')).toMatchObject({ value: 10, previous: null });
    expect(kpi(page, 'lim_people_near')).toMatchObject({ value: 1, previous: null });
    expect(kpi(page, 'lim_people_reached')?.value).toBe(1);
    expect(kpi(page, 'lim_people_blocked')?.value).toBe(1);
    expect(slices(page, 'lim_people_state')).toEqual({ OK: 2, NEAR: 1, REACHED: 1, BLOCKED: 1, UNLIMITED: 1 });
    // A channel with no ceiling has no share of a budget to show.
    expect(slices(page, 'lim_budget_used')).toEqual({ MWEB: 50, PORTAL: 120, SYSTEM: 0 });
  });

  it('counts requests by when they were filed and answers by when they were given', async () => {
    await seed();
    const page = await aiLimitsAnalytics(window);

    expect(kpi(page, 'lim_requests')).toMatchObject({ value: 4, previous: 2 });
    expect(kpi(page, 'lim_requests_pending')).toMatchObject({ value: 1, previous: null });
    expect(kpi(page, 'lim_approval_rate')).toMatchObject({ value: 50, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'lim_granted')).toMatchObject({ value: 12.5, previous: 4, format: 'USD' });
    expect(slices(page, 'lim_request_status')).toEqual({ PENDING: 1, APPROVED: 2, REJECTED: 1 });
    expect(series(page, 'lim_requests', 'lim_requests')).toBe(4);
    expect(series(page, 'lim_requests', 'lim_approved')).toBe(2);
    expect(series(page, 'lim_requests', 'lim_rejected')).toBe(2);
  });

  it('counts only the calls people’s own AI apps made as their own', async () => {
    await seed();
    const page = await aiLimitsAnalytics(window);

    expect(kpi(page, 'lim_own_calls')).toMatchObject({ value: 3, previous: 1 });
    expect(slices(page, 'lim_own_by_client')).toEqual({ Claude: 2, ChatGPT: 1 });
    expect(series(page, 'lim_work', 'lim_own_calls')).toBe(3);
    expect(series(page, 'lim_work', 'lim_duncit_calls')).toBe(5);
  });

  it('splits the spend by channel and ranks apps by it, with the limit of the ones that have one', async () => {
    await seed();
    const page = await aiLimitsAnalytics(window);

    expect(slices(page, 'lim_spend_by_channel')).toEqual({ MWEB: 2, NATIVE: 0, PORTAL: 1.75, SYSTEM: 0.25, OTHER: 0, none: 0.1 });
    expect(page.leaderboard?.rows.map((row) => [row.name, ...row.values])).toEqual([
      ['mWeb', 2, 1, 1, 2, null],
      ['CRM', 1.75, 2, 2, 4, 25],
      ['Background work', 0.25, 1, 1, 0, null],
    ]);
  });

  it('breaks a tie on spend by calls, then by name', async () => {
    await insertCalls([
      { at: ago(1), app: 'finance', channel: 'PORTAL', usd: 1 },
      { at: ago(1), app: 'crm', channel: 'PORTAL', usd: 1 },
      { at: ago(1), app: 'admin', channel: 'PORTAL', usd: 0.5 },
      { at: ago(1), app: 'admin', channel: 'PORTAL', usd: 0.5 },
    ]);
    const page = await aiLimitsAnalytics(window);

    expect(page.leaderboard?.rows.map((row) => row.id)).toEqual(['admin', 'crm', 'finance']);
  });

  it('compares with the same dates a year earlier when asked to', async () => {
    await AiLimitRequestModel.collection.insertMany([
      request('PENDING', ago(1)),
      // Between the two periods: part of neither.
      request('REJECTED', ago(40), { decided_at: ago(39) }),
      request('REJECTED', ago(370), { decided_at: ago(369) }),
      request('APPROVED', ago(371), { decided_at: ago(370), granted_usd: 3 }),
    ]);
    await AiUsageCounterModel.collection.insertMany([
      counter('APP', 'crm', { period: 'a', reached_at: ago(40), updated_at: ago(1) }),
      counter('APP', 'crm', { period: 'b', reached_at: ago(370), updated_at: ago(370) }),
    ]);
    const page = await aiLimitsAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));

    expect(kpi(page, 'lim_requests')).toMatchObject({ value: 1, previous: 2 });
    expect(kpi(page, 'lim_approval_rate')).toMatchObject({ value: 0, previous: 50 });
    expect(kpi(page, 'lim_granted')).toMatchObject({ value: 0, previous: 3 });
    expect(kpi(page, 'lim_limits_reached')).toMatchObject({ value: 0, previous: 1 });
  });

  it('links every widget to Usage & Limits', async () => {
    const page = await aiLimitsAnalytics(window);
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];

    expect(page.link).toEqual({ surface: 'ai', path: '/limits' });
    expect(kpi(page, 'lim_blocked_now')?.link).toEqual({ surface: 'ai', path: '/limits' });
    expect(kpi(page, 'lim_requests')?.link).toEqual({ surface: 'ai', path: '/limits/requests' });
    expect(kpi(page, 'lim_people_near')?.link).toEqual({ surface: 'ai', path: '/limits/people' });
    expect(widgets.every((item) => item?.link)).toBe(true);
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await aiLimitsAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(Array.from({ length: 12 }, () => 0));
    expect(page.trends.every((item) => item.series.every((line) => line.values.every((value) => value === 0)))).toBe(true);
    // The three channels with a budget out of the box, none of it used.
    expect(slices(page, 'lim_budget_used')).toEqual({ MWEB: 0, NATIVE: 0, PORTAL: 0 });
    expect(slices(page, 'lim_refused_by_app')).toEqual({});
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
