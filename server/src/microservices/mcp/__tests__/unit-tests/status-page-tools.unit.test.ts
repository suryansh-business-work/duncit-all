/**
 * tech_status_summary, tech_status_history and tech_status_incidents: the public status page for an
 * AI client. The real loaders and uptime maths run; only the store that reads
 * the StatusCheck and Incident collections is replaced.
 */
import { modelStatusHistoryStore, type HistoryPoint, type IncidentRecord, type LatestCheck } from '@observability/statusRoutes';
import { listStatusServices } from '@observability/statusServices';
import { isListedOn } from '../../catalog/visibility';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { CURATED_TOOLS } from '../../tools/curated';
import { statusHistoryTool, statusIncidentsTool, statusSummaryTool } from '../../tools/tech/status-page.tools';
import { toolContext } from './fixtures';

jest.mock('@observability/statusRoutes', () => ({
  ...jest.requireActual('@observability/statusRoutes'),
  modelStatusHistoryStore: { probeDailyByService: jest.fn(), latestByService: jest.fn(), points: jest.fn(), incidents: jest.fn() },
}));

const store = jest.mocked(modelStatusHistoryStore);

const services = listStatusServices();
const [up, down] = services;
const today = new Date().toISOString().slice(0, 10);
const CHECKED_AT = `${today}T00:00:00.000Z`;
const check = (ok: boolean): LatestCheck => ({ ok, status_code: ok ? 200 : 503, latency_ms: 120, checked_at: CHECKED_AT });

const incident = (id: string, serviceKey: string, resolved: boolean): IncidentRecord => ({
  id,
  service_key: serviceKey,
  title: `Incident ${id}`,
  body: 'Slow responses',
  impact: 'degraded',
  status: resolved ? 'resolved' : 'investigating',
  started_at: new Date(Date.now() - 3_600_000),
  resolved_at: resolved ? new Date() : null,
});

const run = (tool: typeof statusSummaryTool | typeof statusIncidentsTool | typeof statusHistoryTool, args: Record<string, unknown>) =>
  tool.run(toolContext({ endpoint: 'tech' }), args) as Promise<Record<string, unknown>>;

beforeEach(() => {
  store.probeDailyByService.mockResolvedValue(new Map([[up.key, new Map([[today, { ok: 10, total: 10 }]])]]));
  store.latestByService.mockResolvedValue(new Map([[up.key, check(true)], [down.key, check(false)]]));
  store.incidents.mockResolvedValue([]);
  store.points.mockResolvedValue([]);
});

describe('both tools', () => {
  it.each([statusSummaryTool, statusHistoryTool, statusIncidentsTool])('$name is read-only, unconfirmed, and on the gateway and the Tech connector only', (tool) => {
    expect(tool).toMatchObject({ risk: 'READ', confirm: false, outward: false, category: 'tech', listedOn: [GATEWAY_ENDPOINT, 'tech'] });
    expect(isListedOn(tool, 'tech')).toBe(true);
    expect(isListedOn(tool, 'crm')).toBe(false);
    expect(CURATED_TOOLS).toContain(tool);
  });

  it.each([statusSummaryTool, statusHistoryTool, statusIncidentsTool])('$name refuses a service the status page does not watch and names the real ones', async (tool) => {
    const refusal = run(tool, { service: 'no-such-app' });
    await expect(refusal).rejects.toBeInstanceOf(ToolInputError);
    await expect(refusal).rejects.toThrow(new RegExp(`Unknown service "no-such-app".*${up.key}`));
    expect(store.incidents).not.toHaveBeenCalled();
  });
});

describe('tech_status_summary', () => {
  it('gives every service its live state, latest probe and uptime, with a one-line verdict', async () => {
    const result = await run(statusSummaryTool, {});
    const rows = result.services as Array<Record<string, unknown>>;
    expect(rows.map((row) => row.key)).toEqual(services.map((service) => service.key));
    expect(rows[0]).toMatchObject({ key: up.key, name: up.name, state: 'operational', latest: check(true), uptime_24h: 100, active_incidents: 0 });
    expect(rows[1]).toMatchObject({ key: down.key, state: 'down', latest: { ok: false, status_code: 503 } });
    // A service with no probe yet and no open incident reads operational, as on the page.
    expect(result.overall).toEqual({ state: 'down', down: 1, degraded: 0, operational: services.length - 1, total: services.length });
    expect(result.summary).toBe(`1 of ${services.length} services down and 0 degraded (worst: down).`);
    expect(result.environment).toBe('production');
  });

  it('returns 7 days of daily uptime by default, and the number asked for', async () => {
    const byDefault = (await run(statusSummaryTool, {})).services as Array<{ daily: Array<{ date: string }> }>;
    expect(byDefault[0].daily).toHaveLength(7);
    expect(byDefault[0].daily.at(-1)?.date).toBe(today);
    const three = (await run(statusSummaryTool, { days: 3 })).services as Array<{ daily: unknown[] }>;
    expect(three[0].daily).toHaveLength(3);
    const all = (await run(statusSummaryTool, { days: 90 })).services as Array<{ daily: unknown[] }>;
    expect(all[0].daily).toHaveLength(90);
  });

  it('narrows to one service when asked', async () => {
    const result = await run(statusSummaryTool, { service: down.key });
    expect((result.services as Array<{ key: string }>).map((row) => row.key)).toEqual([down.key]);
  });

  it('says every service is operational when none is down or without data', async () => {
    store.latestByService.mockResolvedValue(new Map(services.map((service) => [service.key, check(true)])));
    const result = await run(statusSummaryTool, {});
    expect(result.summary).toBe(`All ${services.length} services are operational.`);
  });

  it('gives a service with no probe yet no latest check, and counts degraded services in the verdict', async () => {
    store.latestByService.mockResolvedValue(new Map());
    store.incidents.mockResolvedValue([incident('x', up.key, false)]);
    const result = await run(statusSummaryTool, {});
    const rows = result.services as Array<{ key: string; latest: unknown; state: string; active_incidents: number }>;
    expect(rows[1]).toMatchObject({ key: down.key, latest: null });
    // An open "degraded" incident degrades its service on the page and here.
    expect(rows[0]).toMatchObject({ key: up.key, active_incidents: 1, state: 'degraded' });
    expect(result.summary).toBe(`0 of ${services.length} services down and 1 degraded (worst: degraded).`);
  });

  it('refuses a day count outside 1 to 90', async () => {
    await expect(run(statusSummaryTool, { days: 0 })).rejects.toBeInstanceOf(ToolInputError);
    await expect(run(statusSummaryTool, { days: 91 })).rejects.toBeInstanceOf(ToolInputError);
  });
});

describe('tech_status_incidents', () => {
  beforeEach(() => {
    store.incidents.mockResolvedValue([incident('a', up.key, false), incident('b', down.key, true), incident('c', up.key, true)]);
  });

  it('lists the incidents of the last 90 days with the service name and ISO times, and counts the open ones', async () => {
    const result = await run(statusIncidentsTool, {});
    expect(result).toMatchObject({ count: 3, open: 1 });
    const [first] = result.incidents as Array<Record<string, unknown>>;
    expect(first).toMatchObject({ id: 'a', service_key: up.key, service_name: up.name, resolved_at: null });
    expect(first.started_at).toEqual(expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/));
    const since = store.incidents.mock.calls[0][0] as Date;
    expect(Math.round((Date.now() - since.getTime()) / 86_400_000)).toBe(90);
  });

  it('keeps only the open ones, or only one service’s, when asked', async () => {
    const open = await run(statusIncidentsTool, { open_only: true });
    expect((open.incidents as Array<{ id: string }>).map((row) => row.id)).toEqual(['a']);
    const one = await run(statusIncidentsTool, { service: up.key });
    expect((one.incidents as Array<{ id: string }>).map((row) => row.id)).toEqual(['a', 'c']);
    expect(one).toMatchObject({ count: 2, open: 1 });
  });

  it('answers an empty list when nothing happened', async () => {
    store.incidents.mockResolvedValue([]);
    expect(await run(statusIncidentsTool, {})).toMatchObject({ count: 0, open: 0, incidents: [] });
  });
});

describe('tech_status_history', () => {
  const point = (minute: number, ok: boolean, latency: number | null): HistoryPoint => ({
    t: `${today}T00:${String(minute).padStart(2, '0')}:00.000Z`,
    ok,
    status_code: ok ? 200 : 503,
    latency_ms: latency,
  });

  it('gives one service its probes, the failed count, average latency and daily uptime, as the history view does', async () => {
    const points = [point(1, true, 100), point(2, false, null), point(3, true, 300)];
    store.points.mockResolvedValue(points);
    const result = await run(statusHistoryTool, { service: up.key });
    expect(result).toMatchObject({
      service: up.key,
      name: up.name,
      hours: 24,
      checks: { total: 3, ok: 2, failed: 1, avg_latency_ms: 200 },
      capped: false,
      points,
    });
    const [key, since, limit] = store.points.mock.calls[0];
    expect(key).toBe(up.key);
    expect(Math.round((Date.now() - (since as Date).getTime()) / 3_600_000)).toBe(24);
    expect(limit).toBe(500);
    const daily = result.daily as Array<{ date: string; uptime: number; incidents: number }>;
    expect(daily).toHaveLength(7);
    expect(daily.at(-1)).toMatchObject({ date: today, uptime: 100, incidents: 0 });
  });

  it('reads the hours and days asked for, up to 90 days', async () => {
    const result = await run(statusHistoryTool, { service: up.key, hours: 2160, days: 90 });
    expect(Math.round((Date.now() - (store.points.mock.calls[0][1] as Date).getTime()) / 86_400_000)).toBe(90);
    expect(result).toMatchObject({ hours: 2160, checks: { total: 0, ok: 0, failed: 0, avg_latency_ms: null } });
    expect(result.daily as unknown[]).toHaveLength(90);
  });

  it('says the list is capped when the window held the 500 probes the page keeps', async () => {
    store.points.mockResolvedValue(Array.from({ length: 500 }, (_, index) => point(index % 60, true, 50)));
    const result = await run(statusHistoryTool, { service: up.key });
    expect(result).toMatchObject({ capped: true, checks: { total: 500, failed: 0, avg_latency_ms: 50 } });
  });

  it('refuses no service and hours outside 1 to 2160, before reading anything', async () => {
    await expect(run(statusHistoryTool, {})).rejects.toBeInstanceOf(ToolInputError);
    await expect(run(statusHistoryTool, { service: up.key, hours: 0 })).rejects.toBeInstanceOf(ToolInputError);
    await expect(run(statusHistoryTool, { service: up.key, hours: 2161 })).rejects.toBeInstanceOf(ToolInputError);
    expect(store.points).not.toHaveBeenCalled();
  });
});
