jest.mock('@modules/ai/intel/index/qdrant.client', () => {
  const actual = jest.requireActual('@modules/ai/intel/index/qdrant.client');
  return { ...actual, qdrantUrl: () => 'http://qdrant.test', qdrant: { probe: jest.fn(), ready: jest.fn(), info: jest.fn(), create: jest.fn(), drop: jest.fn() } };
});
jest.mock('@modules/ai/intel/index/intel.search', () => ({ hybridSearch: jest.fn() }));
jest.mock('@modules/ai/intel/sync/intelSync.queue', () => ({ scheduleSync: jest.fn(), scheduleMediaIndex: jest.fn() }));
jest.mock('@modules/ai/intel/connectors/intel.autoConnect', () => ({ ensureBuiltinConnectors: jest.fn(async () => undefined) }));
jest.mock('@microservices/mcp/catalog/catalog', () => ({ getCatalog: () => ({ tools: [] }) }));

import type { IntelActor } from '@modules/ai/intel/access/intel.access';
import type { TurnContext } from '@modules/ai/intel/chat/intel.context';
import { searchTool } from '@modules/ai/intel/chat/tools/search.tool';
import { sourceCards } from '@modules/ai/intel/health/intel.health';
import { rebuildIndex } from '@modules/ai/intel/index/intel.rebuild';
import { hybridSearch } from '@modules/ai/intel/index/intel.search';
import { forgetSharedIndexes, registerSharedIndex } from '@modules/ai/intel/index/intel.shared';
import { IntelDocumentModel } from '@modules/ai/intel/index/intelDocument.model';
import { qdrant } from '@modules/ai/intel/index/qdrant.client';
import { INTEL_CONNECTOR_KINDS, INTEL_SOURCES } from '@modules/ai/intel/intel.constants';
import { IntelSettingsModel } from '@modules/ai/intel/settings/intelSettings.model';
import { intelSettingsService } from '@modules/ai/intel/settings/intelSettings.service';
import { logs } from '@observability/log';
import { daysBefore, NOW, USER } from '../fixtures';

/** Competitors as a source of Intel's own: its card, its place in a rebuild, and who may search it. */

const index = qdrant as unknown as Record<'probe' | 'ready' | 'info' | 'create' | 'drop', jest.Mock>;
const search = hybridSearch as jest.Mock;
const actor = (level: IntelActor['level']): IntelActor => ({ level, user: { id: USER, email: null, roles: [], assigned_city: null, assigned_zones: [] } as unknown as IntelActor['user'] });
const document = (external_id: string, over: Record<string, unknown> = {}) =>
  IntelDocumentModel.create({ key: `COMPETITORS:marketing-competitors:${external_id}`, source: 'COMPETITORS', connector_id: 'marketing-competitors', external_id, scope: 'SHARED', title: external_id, status: 'INDEXED', indexed_at: NOW, ...over });
const card = async (level: IntelActor['level'] = 'SUPER_ADMIN') => (await sourceCards(actor(level))).find(({ source }) => source === 'COMPETITORS');
/** What an employee may read from, as Settings › Access keeps it. */
const allow = async (sources: string[]) => {
  await IntelSettingsModel.create({ key: 'default', revision: 1, sections: { access: { employee: { environments: ['PRODUCTION'], sources, can_request_writes: false, messages_per_day: 50 } } } });
  intelSettingsService.resetCache();
};

jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

beforeEach(() => {
  intelSettingsService.resetCache();
  for (const mock of Object.values(index)) mock.mockReset();
  index.probe.mockResolvedValue({ ok: true, error: '' });
  index.info.mockResolvedValue(null);
  search.mockReset().mockResolvedValue({ ok: true, hits: [] });
  forgetSharedIndexes();
});

describe('its card', () => {
  it('is connected once something was indexed, with how much and when', async () => {
    expect(await card()).toEqual({ source: 'COMPETITORS', state: 'DISCONNECTED', connectors: 1, indexed: 0, last_sync_at: null, detail: 'documents' });
    await document('competitor:1', { indexed_at: daysBefore(2) });
    await document('business:1');
    await document('competitor:2', { status: 'DELETED', indexed_at: daysBefore(-1) });
    await document('competitor:3', { status: 'FAILED' });
    await IntelDocumentModel.create({ key: 'MEDIA:media:1', source: 'MEDIA', connector_id: 'media', external_id: '1', scope: 'SHARED', title: 'File', status: 'INDEXED', indexed_at: daysBefore(-1) });
    expect(await card()).toEqual({ source: 'COMPETITORS', state: 'CONNECTED', connectors: 1, indexed: 2, last_sync_at: NOW, detail: 'documents' });
  });

  it('is an error while the index is down', async () => {
    await document('competitor:1');
    index.probe.mockResolvedValue({ ok: false, error: 'refused' });
    expect(await card()).toMatchObject({ state: 'ERROR', detail: 'index_down', indexed: 1 });
  });

  it('is restricted for who may not read it, the index down or not', async () => {
    await document('competitor:1');
    await allow(['MEDIA']);
    expect(await card('EMPLOYEE')).toMatchObject({ state: 'RESTRICTED', detail: 'documents' });
    index.probe.mockResolvedValue({ ok: false, error: 'refused' });
    expect(await card('EMPLOYEE')).toMatchObject({ state: 'RESTRICTED' });
  });

  it('is there for who may', async () => {
    await document('competitor:1');
    await allow(['COMPETITORS']);
    expect(await card('EMPLOYEE')).toMatchObject({ state: 'CONNECTED' });
  });
});

describe('the sources of Intel', () => {
  it('have it as one of their own, built in and not a connector', () => {
    expect(INTEL_SOURCES).toContain('COMPETITORS');
    expect(INTEL_CONNECTOR_KINDS as readonly string[]).not.toContain('COMPETITORS');
  });

  it('are all a Super Admin’s', async () => {
    const settings = await intelSettingsService.get();
    expect(new Set(intelSettingsService.policyFor(settings, 'SUPER_ADMIN').sources)).toEqual(new Set(INTEL_SOURCES));
  });
});

describe('a rebuild', () => {
  it('starts it again with the shared index, and not with another', async () => {
    const rebuild = jest.fn(async () => 4);
    registerSharedIndex(rebuild);
    await document('competitor:1', { content_hash: 'h', chunk_count: 3 });
    expect(await rebuildIndex(actor('SUPER_ADMIN'), 'STAGING')).toBe(0);
    expect(rebuild).not.toHaveBeenCalled();
    expect(await rebuildIndex(actor('SUPER_ADMIN'), 'SHARED')).toBe(1);
    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(await IntelDocumentModel.findOne().lean()).toMatchObject({ status: 'DELETED', content_hash: '', chunk_count: 0 });
    expect(await rebuildIndex(actor('SUPER_ADMIN'), null)).toBe(1);
    expect(rebuild).toHaveBeenCalledTimes(2);
  });
});

describe('searching it', () => {
  const turn = async (sources: TurnContext['sources']): Promise<TurnContext> =>
    ({ actor: actor('EMPLOYEE'), sources, scopes: ['SHARED'], settings: await intelSettingsService.get(), citationBase: 0 }) as unknown as TurnContext;

  it('is offered to a turn that may read it, and to none that may not', async () => {
    expect(searchTool.available(await turn(['COMPETITORS']))).toBe(true);
    expect(searchTool.available(await turn(['MCP']))).toBe(false);
    expect(JSON.stringify(searchTool.def)).toContain('"COMPETITORS"');
  });

  it('reads only the sources the turn may, whatever was asked for', async () => {
    const ctx = await turn(['COMPETITORS', 'MEDIA']);
    await searchTool.run(ctx, { query: 'who leads on reach', sources: ['COMPETITORS'] });
    await searchTool.run(ctx, { query: 'who leads on reach' });
    await searchTool.run(await turn(['MEDIA']), { query: 'who leads on reach', sources: ['COMPETITORS', 'MEDIA'] });
    expect(search.mock.calls.map(([input]) => input.sources)).toEqual([['COMPETITORS'], ['COMPETITORS', 'MEDIA'], ['MEDIA']]);
  });

  it('answers with a citation that opens the competitor', async () => {
    const hit = { title: 'Competitor: Misfits', url: 'https://marketing.duncit.com/competitors/all/1', source: 'COMPETITORS', environment: 'SHARED', text: 'Score 71/100', page: null, line_start: null, line_end: null };
    search.mockResolvedValue({ ok: true, hits: [hit] });
    const outcome = await searchTool.run(await turn(['COMPETITORS']), { query: 'misfits' });
    expect(outcome.citations).toEqual([expect.objectContaining({ ref: 'S1', title: 'Competitor: Misfits', url: hit.url, source: 'COMPETITORS', snippet: 'Score 71/100' })]);
    expect(outcome.content).toContain('[S1] Competitor: Misfits (competitors, shared)');
  });
});
