/**
 * Analytics `MCP_USAGE` against a real database: tool calls, people and tools by
 * period, how calls ended (failed and refused kept apart, as the MCP console
 * does), what they changed, how long they took, and the connections behind
 * them. A call that named a tool Duncit does not have is counted, never ranked.
 */
import { Types } from 'mongoose';
import { McpConnectionModel } from '@microservices/mcp/auth/oauth.models';
import { McpToolCallModel } from '@microservices/mcp/usage/usage.model';
import { mcpUsageAnalytics } from '../../entity/mcpUsage.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);
const [ASHA, RAVI] = [new Types.ObjectId(), new Types.ObjectId()];

const call = (at: Date, over: object = {}) => ({
  user_id: ASHA,
  user_email: 'asha@duncit.com',
  connection_id: new Types.ObjectId(),
  client_name: 'Claude',
  endpoint: 'gateway',
  tool: 'pods_list',
  category: 'pods',
  kind: 'QUERY',
  risk: 'READ',
  status: 'OK',
  error_code: null,
  duration_ms: 100,
  injection_flags: [],
  args_preview: '{"phone":"9876543210"}',
  reason: 'SECRET REASON',
  created_at: at,
  ...over,
});

let tokens = 0;
const connection = (created: Date, over: object = {}) => {
  tokens += 1;
  return {
    user_id: ASHA,
    client_id: 'c',
    client_name: 'Claude',
    resource: 'r',
    access_hash: `a${tokens}`,
    refresh_hash: `r${tokens}`,
    access_expires_at: NOW,
    refresh_expires_at: new Date(NOW.getTime() + 10 * DAY),
    purge_at: new Date(NOW.getTime() + 100 * DAY),
    issued_at: 1,
    revoked_at: null,
    created_at: created,
    ...over,
  };
};

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) =>
  page.breakdowns.find((item) => item.key === key)?.slices ?? [];
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(breakdownOf(page, key).map((slice) => [slice.key, slice.value]));
const points = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends.find((item) => item.key === trendKey)?.series.find((item) => item.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

async function seed() {
  await McpToolCallModel.collection.insertMany([
    call(ago(1)),
    call(ago(1), { user_id: RAVI, duration_ms: 300 }),
    call(ago(2), { status: 'ERROR', error_code: 'INTERNAL', duration_ms: 200 }),
    call(ago(2), { tool: 'pods_update', risk: 'WRITE', kind: 'MUTATION', endpoint: 'pods', client_name: 'ChatGPT' }),
    call(ago(3), { tool: 'pods_update', risk: 'WRITE', status: 'DENIED', error_code: 'FORBIDDEN', endpoint: 'pods' }),
    call(ago(4), { tool: 'finance_refund', category: 'finance', risk: 'DESTRUCTIVE', status: 'BLOCKED', error_code: 'INJECTION_SUSPECTED', endpoint: 'finance', injection_flags: ['role@text'] }),
    // A tool that does not exist: no area, no risk.
    call(ago(5), { tool: 'made_up', category: 'unknown', risk: 'UNKNOWN', kind: 'UNKNOWN', status: 'INVALID', error_code: 'TOOL_NOT_FOUND' }),
    // Duncit's own assistant, with no connection behind it and no code for what went wrong.
    call(ago(6), { client_name: 'Ask Duncit', connection_id: null, status: 'ERROR', duration_ms: 500 }),
    // The previous period, and one before it.
    call(ago(40), { duration_ms: 50 }),
    call(ago(41), { tool: 'clubs_delete', category: 'clubs', risk: 'DESTRUCTIVE', status: 'INVALID', duration_ms: 150 }),
    call(ago(70), { user_id: RAVI, tool: 'old_tool' }),
  ]);
  await McpConnectionModel.collection.insertMany([
    connection(ago(1)),
    connection(ago(2), { revoked_at: ago(1) }),
    connection(ago(45)),
    connection(ago(50), { refresh_expires_at: ago(20) }),
    connection(ago(90)),
  ]);
}

describe('mcpUsageAnalytics', () => {
  it('counts calls, people and tools, with the previous period beside them', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    expect(kpi(page, 'mcp_calls')).toMatchObject({ value: 8, previous: 2 });
    expect(kpi(page, 'mcp_people')).toMatchObject({ value: 2, previous: 1 });
    // The tool that does not exist is not one of the tools used.
    expect(kpi(page, 'mcp_tools_used')).toMatchObject({ value: 3, previous: 2 });
  });

  it('keeps failed and refused calls apart and rates the rest', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    expect(kpi(page, 'mcp_failed')).toMatchObject({ value: 3, previous: 1, higher_is_better: false });
    expect(kpi(page, 'mcp_refused')).toMatchObject({ value: 2, previous: 0, higher_is_better: false });
    expect(kpi(page, 'mcp_success_rate')).toMatchObject({ value: 37.5, previous: 50, format: 'PERCENT' });
    expect(sum(points(page, 'mcp_results', 'mcp_ok'))).toBe(3);
    expect(sum(points(page, 'mcp_results', 'mcp_failed'))).toBe(3);
    expect(sum(points(page, 'mcp_results', 'mcp_refused'))).toBe(2);
    expect(slices(page, 'mcp_by_status')).toEqual({ OK: 3, ERROR: 2, INVALID: 1, DENIED: 1, BLOCKED: 1 });
    expect(slices(page, 'mcp_errors')).toEqual({
      INTERNAL: 1,
      FORBIDDEN: 1,
      INJECTION_SUSPECTED: 1,
      TOOL_NOT_FOUND: 1,
      none: 1,
    });
    expect(breakdownOf(page, 'mcp_errors').find((slice) => slice.key === 'none')?.label).toBeNull();
  });

  it('counts what the calls would change and what the guard flagged', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    expect(kpi(page, 'mcp_writes')).toMatchObject({ value: 2, previous: 0 });
    expect(kpi(page, 'mcp_destructive')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
    expect(kpi(page, 'mcp_flagged')).toMatchObject({ value: 1, previous: 0 });
    expect(sum(points(page, 'mcp_changes', 'mcp_writes'))).toBe(2);
    expect(sum(points(page, 'mcp_changes', 'mcp_destructive'))).toBe(1);
    expect(slices(page, 'mcp_by_risk')).toEqual({ READ: 4, WRITE: 2, DESTRUCTIVE: 1, UNKNOWN: 1 });
  });

  it('averages the time a call took, per day too', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    // (100 + 300 + 200 + 100 + 100 + 100 + 100 + 500) / 8
    expect(kpi(page, 'mcp_response_time')).toMatchObject({ value: 187.5, previous: 100, format: 'DURATION' });
    // Six days with calls: 200, 150, 100, 100, 100 and 500 on average; the quiet days read 0.
    expect(points(page, 'mcp_response_time', 'mcp_response_time').filter((value) => value > 0)).toEqual([500, 100, 100, 100, 150, 200]);
  });

  it('names areas and connectors, and leaves the gateway and unknown tools to the console', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    expect(slices(page, 'mcp_by_category')).toEqual({ pods: 6, finance: 1, unknown: 1 });
    expect(breakdownOf(page, 'mcp_by_category')[0]).toEqual({ key: 'pods', label: 'Pods', value: 6 });
    expect(breakdownOf(page, 'mcp_by_category').find((slice) => slice.key === 'unknown')?.label).toBeNull();
    expect(breakdownOf(page, 'mcp_by_connector')).toEqual([
      { key: 'gateway', label: null, value: 5 },
      { key: 'pods', label: 'Pods console', value: 2 },
      { key: 'finance', label: 'Finance', value: 1 },
    ]);
    expect(slices(page, 'mcp_by_client')).toEqual({ Claude: 6, ChatGPT: 1, 'Ask Duncit': 1 });
  });

  it('counts connections that still work, and the ones approved in the period', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    expect(kpi(page, 'mcp_connections')).toMatchObject({ value: 3, previous: null });
    expect(kpi(page, 'mcp_new_connections')).toMatchObject({ value: 2, previous: 2 });
  });

  it('ranks tools by calls, then by name, and never a tool that does not exist', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);

    expect(page.leaderboard?.rows.map((row) => [row.name, row.caption, ...row.values])).toEqual([
      ['pods_list', 'Pods', 4, 2, 2, 0, 50, 275],
      ['pods_update', 'Pods', 2, 1, 0, 1, 50, 100],
      ['finance_refund', 'Finance', 1, 1, 0, 1, 0, 100],
    ]);
  });

  it('gives a tool whose area is gone no caption', async () => {
    await McpToolCallModel.collection.insertMany([call(ago(1), { category: 'retired-area' })]);
    const page = await mcpUsageAnalytics(window);

    expect(page.leaderboard?.rows[0]).toMatchObject({ name: 'pods_list', caption: null });
  });

  it('links every widget to the MCP console and carries nothing anybody typed', async () => {
    await seed();
    const page = await mcpUsageAnalytics(window);
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    const body = JSON.stringify(page);

    expect(page.link).toEqual({ surface: 'mcp', path: '/' });
    expect(kpi(page, 'mcp_calls')?.link).toEqual({ surface: 'mcp', path: '/activity' });
    expect(kpi(page, 'mcp_connections')?.link).toEqual({ surface: 'mcp', path: '/connections' });
    expect(widgets.every((item) => item?.link)).toBe(true);
    expect(body).not.toContain('SECRET REASON');
    expect(body).not.toContain('9876543210');
    expect(body).not.toContain('asha@duncit.com');
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await mcpUsageAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(Array.from({ length: 12 }, () => 0));
    expect(page.trends.every((item) => item.series.every((line) => line.values.every((value) => value === 0)))).toBe(true);
    expect(page.breakdowns.every((item) => item.slices.every((slice) => slice.value === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
