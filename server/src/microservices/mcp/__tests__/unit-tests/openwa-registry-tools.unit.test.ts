import { OPENWA_REGISTRY_TOOLS, openwaCapabilitiesTool, openwaCoverageTool, openwaGapsTool, openwaUnsupportedTool } from '../../tools/openwa/registry.tools';
import { toolContext, type FakeContext } from './fixtures';

/** The capability registry for an AI client, read from openwaCoverage a page at a time. */
const row = (op: string, over: Record<string, unknown> = {}) => ({
  op,
  method: 'GET',
  path: `/${op}`,
  area: 'messages',
  access: 'READ',
  status: 'IMPLEMENTED',
  tool: `openwa_${op.toLowerCase()}`,
  engines: 'both',
  outward: false,
  reason: null,
  note: `${op} note`,
  enabled: true,
  engine_supported: true,
  gap: null,
  test: null,
  ...over,
});

const ROWS = [
  row('A'),
  row('B', { status: 'EXCLUDED', reason: 'SECURITY', tool: null }),
  row('C', { engines: 'baileys', engine_supported: false, gap: 'Implemented, but the engine cannot do it.' }),
  row('D', { status: 'EXISTING', tool: 'crm_wa_send' }),
  row('E', { engines: 'wwjs', engine_supported: null }),
];

const coverage = (rows = ROWS) => ({
  assessed_version: '0.33.0',
  engine: 'baileys',
  engines: ['baileys'],
  total: 207,
  by_status: [{ key: 'IMPLEMENTED', count: 135 }],
  by_access: [],
  by_area: [],
  by_reason: [],
  tested: 9,
  verified: 8,
  gaps: 3,
  returned: rows.length,
  rows,
});

let context: FakeContext;
const filterSent = () => context.execute.mock.calls[0][1].filter;

beforeEach(() => {
  context = toolContext();
  context.execute.mockResolvedValue({ data: { openwaCoverage: coverage() } });
});

describe('openwa_capabilities', () => {
  it('sends only the filters given and answers a page of the rows', async () => {
    const result = await openwaCapabilitiesTool.run(context, { status: 'IMPLEMENTED', access: 'READ', area: 'messages', search: 'send', page: 2, page_size: 2 });
    expect(filterSent()).toEqual({ status: 'IMPLEMENTED', access: 'READ', area: 'messages', search: 'send' });
    expect(result).toEqual({ assessed_version: '0.33.0', engine: 'baileys', matched: 5, rows: [ROWS[2], ROWS[3]], page: 2, page_size: 2, has_more: true });
  });

  it('answers the first fifty by default, and says when there is nothing after', async () => {
    const result = (await openwaCapabilitiesTool.run(context, {})) as { rows: unknown[]; page: number; page_size: number; has_more: boolean };
    expect(filterSent()).toEqual({});
    expect(result).toMatchObject({ page: 1, page_size: 50, has_more: false });
    expect(result.rows).toHaveLength(5);
  });

  it('refuses a page larger than a hundred or an unknown filter', async () => {
    await expect(openwaCapabilitiesTool.run(context, { page_size: 101 })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    await expect(openwaCapabilitiesTool.run(context, { status: 'MAYBE' })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    await expect(openwaCapabilitiesTool.run(context, { gaps_only: true })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('openwa_coverage', () => {
  it('answers the totals without the rows', async () => {
    const result = await openwaCoverageTool.run(context, {});
    expect(filterSent()).toEqual({});
    expect(result).toEqual({
      assessed_version: '0.33.0',
      engine: 'baileys',
      engines: ['baileys'],
      total: 207,
      by_status: [{ key: 'IMPLEMENTED', count: 135 }],
      by_access: [],
      by_area: [],
      by_reason: [],
      tested: 9,
      verified: 8,
      gaps: 3,
    });
  });
});

describe('openwa_gaps', () => {
  it('asks for gaps only and answers each with why, paged', async () => {
    const gaps = [row('C', { gap: 'engine' }), row('F', { status: 'UNASSESSED', tool: null, gap: 'Nobody has assessed this gateway operation yet.' })];
    context.execute.mockResolvedValue({ data: { openwaCoverage: coverage(gaps) } });
    const result = await openwaGapsTool.run(context, { page: 2, page_size: 1 });
    expect(filterSent()).toEqual({ gaps_only: true });
    expect(result).toEqual({
      matched: 2,
      rows: [{ op: 'F', tool: null, status: 'UNASSESSED', gap: 'Nobody has assessed this gateway operation yet.' }],
      page: 2,
      page_size: 1,
      has_more: false,
    });
  });
});

describe('openwa_unsupported', () => {
  it('lists the exclusions with their reason and what the engine cannot do — nothing that runs', async () => {
    const result = await openwaUnsupportedTool.run(context, {});
    expect(result).toEqual({
      engine: 'baileys',
      engines: ['baileys'],
      matched: 2,
      rows: [
        { op: 'B', why: 'SECURITY', note: 'B note', fix: null },
        { op: 'C', why: 'ENGINE (baileys only)', note: 'C note', fix: 'Link a number on the Baileys engine (CRM › WhatsApp › Accounts › Add account, or crm_wa_add_account with engine), then name that account with account_id. The same number can be linked on both engines.' },
      ],
      page: 1,
      page_size: 50,
      has_more: false,
    });
  });

  it('says to link a whatsapp-web.js account for what only that engine can do', async () => {
    context.execute.mockResolvedValue({ data: { openwaCoverage: coverage([row('F', { engines: 'wwjs', engine_supported: false })]) } });
    const result = await openwaUnsupportedTool.run(context, {});
    expect(result.rows).toEqual([
      { op: 'F', why: 'ENGINE (wwjs only)', note: 'F note', fix: 'Link a number on the whatsapp-web.js engine (CRM › WhatsApp › Accounts › Add account, or crm_wa_add_account with engine), then name that account with account_id. The same number can be linked on both engines.' },
    ]);
  });
});

describe('OPENWA_REGISTRY_TOOLS', () => {
  it('are read-only tools listed where the OpenWA tools are', () => {
    expect(OPENWA_REGISTRY_TOOLS.map((tool) => [tool.name, tool.risk, tool.confirm, tool.category])).toEqual([
      ['openwa_capabilities', 'READ', false, 'openwa'],
      ['openwa_coverage', 'READ', false, 'openwa'],
      ['openwa_gaps', 'READ', false, 'openwa'],
      ['openwa_unsupported', 'READ', false, 'openwa'],
    ]);
  });
});
