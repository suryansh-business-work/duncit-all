/**
 * tech_runtime_health and tech_runtime_error_details: Tech > Runtime Health
 * through the portal's own GraphQL, as the signed-in person — so the
 * TECH_MANAGER gate on the resolvers decides who reads it.
 */
import { Kind, validate, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { isListedOn } from '../../catalog/visibility';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { CURATED_TOOLS } from '../../tools/curated';
import { instructionsFor, RUNTIME_HEALTH_RULE } from '../../server/mcp.server';
import { runtimeErrorDetailsTool, runtimeHealthTool } from '../../tools/tech/runtime-health.tools';
import { toolContext, type FakeContext } from './fixtures';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();

const deployment = (release: string, status: string) => ({
  release,
  status,
  services: ['server'],
  smokePassed: status === 'HEALTHY',
  rolledBack: false,
  startedAt: '2026-12-02T10:00:00.000Z',
  finishedAt: '2026-12-02T10:05:00.000Z',
});
const app = (source: string, errors: number, crashes: number) => ({ source, errors, crashes, warnings: 0, lastSeenAt: '2026-12-02T09:00:00.000Z', latestRelease: null });

const OVERVIEW = {
  environment: 'staging',
  hours: 24,
  generatedAt: '2026-12-02T10:10:00.000Z',
  release: 'f3aac70ec',
  totalErrors: 40,
  totalCrashes: 3,
  apps: Array.from({ length: 12 }, (_, i) => app(`portal:p${i}`, 12 - i, i < 3 ? 1 : 0)),
  failedRoutes: Array.from({ length: 15 }, (_, i) => ({ source: 'mWeb', page: `/p${i}`, errors: 15 - i, lastMessage: 'boom', lastSeenAt: null })),
  apiFailures: [{ operation: 'PodDetails', errors: 5, requests: 100, errorRate: 0.05 }],
  deployments: Array.from({ length: 7 }, (_, i) => deployment(`abcdef${i}`, i === 0 ? 'HEALTHY' : 'FAILED')),
};

let context: FakeContext;
beforeEach(() => {
  context = toolContext({ endpoint: 'tech' });
});

const respond = (field: string, value: unknown) => context.execute.mockResolvedValue({ data: { [field]: value } });

describe('both tools', () => {
  it.each([runtimeHealthTool, runtimeErrorDetailsTool])('$name is read-only, unconfirmed, and on the gateway and tech connector only', (tool) => {
    expect(tool).toMatchObject({ risk: 'READ', confirm: false, outward: false, category: 'tech', listedOn: [GATEWAY_ENDPOINT, 'tech'] });
    expect(isListedOn(tool, 'tech')).toBe(true);
    expect(isListedOn(tool, 'crm')).toBe(false);
    expect(CURATED_TOOLS).toContain(tool);
  });

  it('ask the API only for what its schema has, and only read', async () => {
    respond('runtimeHealthOverview', OVERVIEW);
    await runtimeHealthTool.run(context, {});
    respond('runtimeHealthRouteErrors', []);
    await runtimeErrorDetailsTool.run(context, { source: 'mWeb', page: '/pods/:id' });
    for (const [document] of context.execute.mock.calls as [DocumentNode][]) {
      expect(validate(catalog.schema, document)).toEqual([]);
      const operations = document.definitions.filter((definition) => definition.kind === Kind.OPERATION_DEFINITION);
      expect(operations.map((operation) => operation.operation)).toEqual(['query']);
    }
  });

  it('are named in the tech connector’s instructions and nowhere unrelated', () => {
    expect(instructionsFor('tech')).toContain(RUNTIME_HEALTH_RULE);
    expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(RUNTIME_HEALTH_RULE);
    expect(instructionsFor('marketing')).not.toContain(RUNTIME_HEALTH_RULE);
  });
});

describe('tech_runtime_health', () => {
  it('passes the window on and returns a compact summary with the top offenders', async () => {
    respond('runtimeHealthOverview', OVERVIEW);
    const report = (await runtimeHealthTool.run(context, { hours: 6 })) as Record<string, unknown[]> & Record<string, unknown>;
    expect(context.execute).toHaveBeenCalledWith(expect.anything(), { hours: 6 });
    expect(report).toMatchObject({
      summary: '3 crashes and 40 errors in staging over the last 24 hours. Latest deploy: abcdef0 HEALTHY.',
      environment: 'staging',
      release: 'f3aac70ec',
      total_errors: 40,
      total_crashes: 3,
    });
    expect(report.apps).toHaveLength(10);
    expect(report.top_failed_routes).toHaveLength(10);
    expect(report.top_api_failures).toEqual(OVERVIEW.apiFailures);
    expect(report.latest_deployments).toHaveLength(5);
  });

  it('asks for the default window when none is given', async () => {
    respond('runtimeHealthOverview', OVERVIEW);
    await runtimeHealthTool.run(context, {});
    expect(context.execute).toHaveBeenCalledWith(expect.anything(), { hours: null });
  });

  it.each([
    ['errors but no crashes', { totalCrashes: 0 }, 'No crashes; 40 errors in staging over the last 24 hours. Latest deploy: abcdef0 HEALTHY.'],
    ['a clean window and no deploy', { totalCrashes: 0, totalErrors: 0, deployments: [] }, 'No errors logged in staging over the last 24 hours. No deploy recorded here yet.'],
  ])('says so plainly with %s', async (_label, over, summary) => {
    respond('runtimeHealthOverview', { ...OVERVIEW, ...over });
    expect(await runtimeHealthTool.run(context, {})).toMatchObject({ summary });
  });

  it.each([[{ hours: 0 }], [{ hours: 721 }], [{ hours: 1.5 }], [{ environment: 'production' }]])('refuses %o without calling the API', async (args) => {
    await expect(runtimeHealthTool.run(context, args)).rejects.toBeInstanceOf(ToolInputError);
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('passes on that the person may not read Runtime Health', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(runtimeHealthTool.run(context, {})).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
  });
});

describe('tech_runtime_error_details', () => {
  const SAMPLES = [{ id: 'l1', message: 'x is undefined', name: 'TypeError', stack: 'at a', release: '1.87.0', url: '/pods/1', createdAt: '2026-12-02T09:00:00.000Z' }];

  it('returns the samples for one page of one app, with the filters trimmed', async () => {
    respond('runtimeHealthRouteErrors', SAMPLES);
    const result = await runtimeErrorDetailsTool.run(context, { source: ' mWeb ', page: '/pods/:id', hours: 48 });
    expect(context.execute).toHaveBeenCalledWith(expect.anything(), { source: 'mWeb', page: '/pods/:id', hours: 48 });
    expect(result).toEqual({ source: 'mWeb', page: '/pods/:id', count: 1, samples: SAMPLES });
  });

  it('asks for the default window when none is given', async () => {
    respond('runtimeHealthRouteErrors', []);
    expect(await runtimeErrorDetailsTool.run(context, { source: 'server', page: 'process' })).toMatchObject({ count: 0 });
    expect(context.execute).toHaveBeenCalledWith(expect.anything(), { source: 'server', page: 'process', hours: null });
  });

  it.each([[{ page: '/x' }], [{ source: 'mWeb' }], [{ source: '', page: '/x' }], [{ source: 'mWeb', page: 'x'.repeat(301) }], [{ source: 'mWeb', page: '/x', user: 'u1' }]])(
    'refuses %o without calling the API',
    async (args) => {
      await expect(runtimeErrorDetailsTool.run(context, args)).rejects.toBeInstanceOf(ToolInputError);
      expect(context.execute).not.toHaveBeenCalled();
    },
  );

  it('passes on a refusal from the API', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(runtimeErrorDetailsTool.run(context, { source: 'mWeb', page: '/' })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});
