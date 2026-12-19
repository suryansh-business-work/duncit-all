jest.mock('../../tools/uploads/download-file.store', () => ({ ...jest.requireActual('../../tools/uploads/download-file.store'), storeDownload: jest.fn() }));

import { validate, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { strategicResolvers } from '@modules/crm/strategic/strategic.resolver';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { CURATED_TOOLS } from '../../tools/curated';
import * as nearby from '../../tools/onboarding/strategic-nearby.tools';
import * as read from '../../tools/onboarding/strategic-read.tools';
import * as research from '../../tools/onboarding/strategic-research.tools';
import { STRATEGIC_LISTING, STRATEGIC_RULE } from '../../tools/onboarding/strategic.shared';
import { storeDownload } from '../../tools/uploads/download-file.store';
import { toolContext, type FakeContext } from './fixtures';

/**
 * Onboarding › Strategic Onboarding on MCP. The tools run the console's own
 * operations, so a role or a rule of the console is the API's to enforce; what
 * they add is checked here: exact inputs, the right document, the person's yes.
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const { schema } = getCatalog();

const DOCUMENTS: Array<[string, DocumentNode]> = [
  ['ANCHORS', read.ANCHORS],
  ['RESULTS', read.RESULTS],
  ['MAP', read.MAP],
  ['CONTACT', read.CONTACT],
  ['EVIDENCE', read.EVIDENCE],
  ['DUPLICATES', read.DUPLICATES],
  ['RESOLVE', research.RESOLVE],
  ['START', research.START],
  ['STATUS', research.STATUS],
  ['CANCEL', research.CANCEL],
  ['RETRY', research.RETRY],
  ['REFRESH', research.REFRESH],
  ['SCHEDULE', research.SCHEDULE],
  ['CALCULATE', research.CALCULATE],
  ['SYNC', research.SYNC],
  ['EXPORT', research.EXPORT],
];

const ANCHOR = '64b7f0c2a1e4c9d3f0a1c001';
const TARGET = '64b7f0c2a1e4c9d3f0a1c002';
const JOB = '64b7f0c2a1e4c9d3f0a1c003';

const STRATEGIC = CURATED_TOOLS.filter((tool) => tool.name.startsWith('strategic_'));
const NEARBY = new Set(nearby.STRATEGIC_NEARBY_TOOLS.map((tool) => tool.name));

const toolNamed = (name: string) => CURATED_TOOLS.find((each) => each.name === name);
let context: FakeContext;
const run = async (name: string, args: Record<string, unknown>) => {
  const tool = toolNamed(name);
  if (!tool) throw new Error(`${name} is not curated`);
  return tool.run(context, args);
};

beforeEach(() => {
  context = toolContext({ endpoint: 'onboarding' });
});

describe('the strategic tools', () => {
  /** name → [risk, needs the person's yes] */
  const TOOLS: Record<string, [string, boolean]> = {
    strategic_list_anchors: ['READ', false],
    strategic_resolve_location: ['WRITE', false],
    strategic_start_research: ['WRITE', false],
    strategic_get_research_status: ['READ', false],
    strategic_get_research_results: ['READ', false],
    strategic_get_nearby_partners: ['READ', false],
    strategic_get_map_network: ['READ', false],
    strategic_get_partner_contact: ['READ', false],
    strategic_calculate_compatibility: ['WRITE', false],
    strategic_get_score_evidence: ['READ', false],
    strategic_check_duplicates: ['READ', false],
    strategic_sync_crm: ['WRITE', true],
    strategic_get_connections: ['READ', false],
    strategic_refresh_research: ['WRITE', false],
    strategic_schedule_research: ['WRITE', true],
    strategic_cancel_research: ['DESTRUCTIVE', true],
    strategic_retry_research: ['WRITE', false],
    strategic_export_report: ['READ', false],
  };

  it('are exactly these eighteen, beside the nearby mapping', () => {
    const served = STRATEGIC.filter((tool) => !NEARBY.has(tool.name)).map((tool) => tool.name);
    expect(served).toHaveLength(18);
    expect(new Set(served)).toEqual(new Set(Object.keys(TOOLS)));
  });

  it.each(Object.entries(TOOLS))('%s has the right risk, asks for a yes when it should, and is on the right connectors', (name, [risk, confirm]) => {
    const tool = toolNamed(name);
    expect(tool).toMatchObject({ category: 'onboarding', risk, confirm, listedOn: [GATEWAY_ENDPOINT, 'onboarding', 'crm'] });
    expect(Boolean(tool?.description.includes('Confirm with the user first'))).toBe(confirm);
    const label = { READ: 'Read-only', WRITE: 'Writes data', DESTRUCTIVE: 'Destructive' }[risk];
    expect(tool?.description).toContain(`[Onboarding · ${label}]`);
  });

  it('says which ones search Google and Instagram: an agent should know they spend and reach outside', () => {
    const outward = STRATEGIC.filter((tool) => !NEARBY.has(tool.name) && tool.outward).map((tool) => tool.name);
    expect(outward.sort()).toEqual(['strategic_refresh_research', 'strategic_resolve_location', 'strategic_retry_research', 'strategic_schedule_research', 'strategic_start_research']);
  });

  it.each(DOCUMENTS)('%s is valid against the served schema', (_name, document) => {
    expect(validate(schema, document)).toEqual([]);
  });

  it('say the contact and the file are audited, and that a contact is not a reason to call', () => {
    for (const name of ['strategic_get_partner_contact', 'strategic_export_report']) expect(toolNamed(name)?.description).toContain('audit log');
    expect(toolNamed('strategic_get_partner_contact')?.description).toContain('never call, message or email anybody');
    // No list hands out a phone or email by itself.
    for (const document of [read.ANCHORS, read.RESULTS, read.MAP, read.EVIDENCE]) expect(JSON.stringify(document)).not.toMatch(/"(phone|email|whatsapp|contacts)"/);
  });

  it('are explained to the gateway, onboarding and CRM connectors, and no other', () => {
    for (const endpoint of STRATEGIC_LISTING) expect(instructionsFor(endpoint)).toContain(STRATEGIC_RULE);
    for (const endpoint of ['marketing', 'pods']) expect(instructionsFor(endpoint)).not.toContain(STRATEGIC_RULE);
    for (const name of STRATEGIC_RULE.match(/strategic_[a-z_]+/g) ?? []) expect(STRATEGIC.map((tool) => tool.name)).toContain(name);
  });
});

describe('reading the network', () => {
  const page = { total: 0, page: 1, page_size: 25, rows: [] };

  it.each([
    ['NAME', 'name', 'asc'],
    ['CITY', 'city', 'asc'],
    ['LAST_RESEARCHED', 'last_researched_at', 'desc'],
    ['CONNECTIONS', 'connections', 'desc'],
  ])('lists anchors by %s', async (sort, sort_by, sort_dir) => {
    context.execute.mockResolvedValue({ data: { strategicAnchorsTable: page } });
    await expect(run('strategic_list_anchors', { type: 'HOST', search: ' barn ', sort, page: 2, page_size: 100 })).resolves.toEqual(page);
    expect(context.execute).toHaveBeenCalledWith(read.ANCHORS, { type: 'HOST', query: { search: 'barn', page: 2, page_size: 100, sort_by, sort_dir } });
  });

  it('asks for the first page by name when nothing else is said', async () => {
    context.execute.mockResolvedValue({ data: { strategicAnchorsTable: page } });
    await run('strategic_list_anchors', { type: 'VENUE', search: '  ' });
    expect(context.execute.mock.calls[0][1]).toEqual({ type: 'VENUE', query: { page: 1, page_size: 25, sort_by: 'name', sort_dir: 'asc' } });
  });

  const ALL_FILTERS = { target: 'HOST', crm_status: 'NEW', max_distance_km: 5, min_compatibility_score: 60, min_quality_score: 70 };
  const TABLE_FILTERS = [
    { field: 'entity_type', op: 'eq', value: 'HOST' },
    { field: 'crm_status', op: 'eq', value: 'NEW' },
    { field: 'distance_km', op: 'lte', value: '5' },
    { field: 'compatibility_score', op: 'gte', value: '60' },
    { field: 'quality_score', op: 'gte', value: '70' },
  ];

  it('turns plain filters into the table’s own, zero included, and nothing into none', () => {
    expect(read.tableFilters(ALL_FILTERS)).toEqual(TABLE_FILTERS);
    expect(read.tableFilters({ min_quality_score: 0 })).toEqual([{ field: 'quality_score', op: 'gte', value: '0' }]);
    expect(read.tableFilters({})).toEqual([]);
  });

  it('reads one research’s results, and every connection of a record without one', async () => {
    context.execute.mockResolvedValue({ data: { strategicResultsTable: page } });
    await run('strategic_get_research_results', { anchor_id: ANCHOR, job_id: JOB, search: 'clay', ...ALL_FILTERS });
    expect(context.execute).toHaveBeenLastCalledWith(read.RESULTS, { anchor_id: ANCHOR, job_id: JOB, query: { search: 'clay', page: 1, page_size: 25, filters: TABLE_FILTERS } });
    await run('strategic_get_research_results', { anchor_id: ANCHOR, job_id: JOB });
    expect(context.execute).toHaveBeenLastCalledWith(read.RESULTS, { anchor_id: ANCHOR, job_id: JOB, query: { page: 1, page_size: 25, filters: [] } });
    await run('strategic_get_connections', { anchor_id: ANCHOR, search: 'clay', target: 'HOST' });
    expect(context.execute).toHaveBeenLastCalledWith(read.RESULTS, { anchor_id: ANCHOR, query: { search: 'clay', page: 1, page_size: 25, filters: [TABLE_FILTERS[0]] } });
    await run('strategic_get_connections', { anchor_id: ANCHOR });
    expect(context.execute).toHaveBeenLastCalledWith(read.RESULTS, { anchor_id: ANCHOR, query: { page: 1, page_size: 25, filters: [] } });
  });

  it('keeps nearby partners to onboarded ones, nearest first', async () => {
    context.execute.mockResolvedValue({ data: { strategicResultsTable: page } });
    await run('strategic_get_nearby_partners', { anchor_id: ANCHOR, search: 'barn', max_distance_km: 3 });
    const onboarded = { field: 'crm_status', op: 'eq', value: 'ONBOARDED' };
    const order = { page: 1, page_size: 25, sort_by: 'distance_km', sort_dir: 'asc' };
    expect(context.execute).toHaveBeenLastCalledWith(read.RESULTS, { anchor_id: ANCHOR, query: { search: 'barn', ...order, filters: [onboarded, { field: 'distance_km', op: 'lte', value: '3' }] } });
    await run('strategic_get_nearby_partners', { anchor_id: ANCHOR });
    expect(context.execute).toHaveBeenLastCalledWith(read.RESULTS, { anchor_id: ANCHOR, query: { ...order, filters: [onboarded] } });
    await expect(run('strategic_get_nearby_partners', { anchor_id: ANCHOR, crm_status: 'PENDING' })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
  });

  it('reads the map, of one research when asked', async () => {
    const map = { nodes: [], total: 0, unplaced: 0, truncated: false };
    context.execute.mockResolvedValue({ data: { strategicMapNetwork: map } });
    await expect(run('strategic_get_map_network', { anchor_id: ANCHOR })).resolves.toEqual(map);
    expect(context.execute).toHaveBeenLastCalledWith(read.MAP, { anchor_id: ANCHOR, query: { filters: [] } });
    await run('strategic_get_map_network', { anchor_id: ANCHOR, job_id: JOB, target: 'HOST' });
    expect(context.execute).toHaveBeenLastCalledWith(read.MAP, { anchor_id: ANCHOR, job_id: JOB, query: { filters: [TABLE_FILTERS[0]] } });
  });

  it('checks a duplicate with the contact values the form takes', async () => {
    const answer = { lead_type: 'HOST_LEAD', is_duplicate: false, crm_matches: [], queued_candidates: [] };
    context.execute.mockResolvedValue({ data: { strategicDuplicates: answer } });
    await expect(run('strategic_check_duplicates', { type: 'HOST', name: 'Clay Studio', phones: ['9811122233'] })).resolves.toEqual(answer);
    expect(context.execute).toHaveBeenCalledWith(read.DUPLICATES, { type: 'HOST', input: { name: 'Clay Studio', phones: ['9811122233'] } });
  });
});

describe('each one-record tool', () => {
  const answer = { id: 'answer' };

  it.each([
    ['strategic_get_partner_contact', { id: TARGET }, read.CONTACT, 'strategicContact', { id: TARGET }],
    ['strategic_get_score_evidence', { anchor_id: ANCHOR, target_id: TARGET }, read.EVIDENCE, 'strategicScoreEvidence', { anchor_id: ANCHOR, target_id: TARGET }],
    ['strategic_resolve_location', { id: ANCHOR }, research.RESOLVE, 'resolveStrategicLocation', { id: ANCHOR, refresh: false }],
    ['strategic_get_research_status', { job_id: JOB }, research.STATUS, 'strategicResearchJob', { id: JOB }],
    ['strategic_calculate_compatibility', { anchor_id: ANCHOR, target_id: TARGET }, research.CALCULATE, 'calculateStrategicCompatibility', { anchor_id: ANCHOR, target_id: TARGET }],
    ['strategic_sync_crm', { id: TARGET }, research.SYNC, 'syncStrategicCrm', { id: TARGET }],
    ['strategic_refresh_research', { anchor_id: ANCHOR }, research.REFRESH, 'refreshStrategicResearch', { anchor_id: ANCHOR }],
    ['strategic_cancel_research', { job_id: JOB }, research.CANCEL, 'cancelStrategicResearch', { id: JOB }],
    ['strategic_retry_research', { job_id: JOB }, research.RETRY, 'retryStrategicResearch', { id: JOB }],
  ])('%s runs its own operation and returns its answer', async (name, args, document, field, variables) => {
    context.execute.mockResolvedValue({ data: { [field]: answer } });
    await expect(run(name, args)).resolves.toEqual(answer);
    expect(context.execute).toHaveBeenCalledWith(document, variables);
  });

  it.each([
    ['strategic_get_partner_contact', { id: 'the-barn' }],
    ['strategic_get_score_evidence', { anchor_id: ANCHOR }],
    ['strategic_resolve_location', { id: ANCHOR, address: '12 100 Feet Road' }],
    ['strategic_get_research_status', {}],
    ['strategic_list_anchors', { type: 'BRAND' }],
    ['strategic_get_research_results', { anchor_id: ANCHOR }],
    ['strategic_get_connections', { anchor_id: ANCHOR, page_size: 101 }],
    ['strategic_check_duplicates', { name: 'Clay' }],
    ['strategic_export_report', { anchor_id: ANCHOR, format: 'CSV' }],
  ])('%s refuses a wrong call before the API is asked', async (name, args) => {
    await expect(run(name, args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('passes the API’s own refusal on with its code', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run('strategic_get_partner_contact', { id: TARGET })).rejects.toMatchObject({ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } });
  });
});

describe('asking for a research', () => {
  /** What the form sends when only the targets are picked. */
  const DEFAULTS = { radius_km: 5, category_ids: [], keywords: '', require_contact: false, require_events: false, include_crm: true, include_new: true, include_onboarded: true };

  it('starts one per anchor with the form’s own defaults', async () => {
    context.execute.mockResolvedValue({ data: { startStrategicResearch: [{ id: JOB }] } });
    await expect(run('strategic_start_research', { anchor_ids: [ANCHOR], targets: ['VENUE', 'HOST'], radius_km: 12 })).resolves.toEqual([{ id: JOB }]);
    expect(context.execute).toHaveBeenCalledWith(research.START, { anchor_ids: [ANCHOR], input: { ...DEFAULTS, targets: ['HOST', 'VENUE'], radius_km: 12 } });
  });

  it('schedules one every 7, 14, 30 or 90 days', async () => {
    context.execute.mockResolvedValue({ data: { scheduleStrategicResearch: { id: 's1' } } });
    await run('strategic_schedule_research', { anchor_id: ANCHOR, every_days: 30, targets: ['HOST'] });
    expect(context.execute).toHaveBeenCalledWith(research.SCHEDULE, { anchor_id: ANCHOR, every_days: 30, input: { ...DEFAULTS, targets: ['HOST'] } });
  });

  it('refreshes one result when it is named', async () => {
    context.execute.mockResolvedValue({ data: { refreshStrategicResearch: { id: JOB } } });
    await run('strategic_refresh_research', { anchor_id: ANCHOR, target_id: TARGET });
    expect(context.execute).toHaveBeenCalledWith(research.REFRESH, { anchor_id: ANCHOR, target_id: TARGET });
  });

  it.each([
    ['no anchor', 'strategic_start_research', { anchor_ids: [], targets: ['HOST'] }],
    ['more than ten anchors', 'strategic_start_research', { anchor_ids: Array.from({ length: 11 }, () => ANCHOR), targets: ['HOST'] }],
    ['nobody to look for', 'strategic_start_research', { anchor_ids: [ANCHOR], targets: [] }],
    ['too wide a circle', 'strategic_start_research', { anchor_ids: [ANCHOR], targets: ['HOST'], radius_km: 51 }],
    ['a typed address', 'strategic_start_research', { anchor_ids: [ANCHOR], targets: ['HOST'], address: 'Indiranagar' }],
    ['another rhythm', 'strategic_schedule_research', { anchor_id: ANCHOR, every_days: 8, targets: ['HOST'] }],
  ])('refuses %s before the API is asked', async (_case, name, args) => {
    await expect(run(name, args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('strategic_export_report', () => {
  const file = { filename: 'strategic-network-the-barn.pdf', mime_type: 'application/pdf', base64: 'JVBERi0=', count: 12, total: 14 };
  const stored = { url: 'https://mcp.duncit.test/d/1', expires_at: '2026-12-18T10:10:00.000Z', file_name: file.filename, mime: file.mime_type, bytes: 5 };

  it('answers with a private link and the counts, never the bytes', async () => {
    context.execute.mockResolvedValue({ data: { strategicExport: file } });
    jest.mocked(storeDownload).mockResolvedValue(stored);
    const answer = await run('strategic_export_report', { anchor_id: ANCHOR });
    expect(context.execute).toHaveBeenCalledWith(research.EXPORT, { anchor_id: ANCHOR, format: 'PDF' });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: file.filename, mime: file.mime_type, base64: file.base64 });
    expect(answer).toEqual({ summary: `${file.filename} is ready: the link saves it until ${stored.expires_at}.`, count: 12, total: 14, ...stored });
    expect(JSON.stringify(answer)).not.toContain(file.base64);
  });

  it('stores nothing when the export was refused', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run('strategic_export_report', { anchor_id: ANCHOR, job_id: JOB, format: 'XLSX' })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(storeDownload).not.toHaveBeenCalled();
  });
});

describe('the API behind the tools', () => {
  it('is switched by the same feature flag, so the tools stop with the console', () => {
    // Every operation a tool sends is one the gated resolver map answers.
    const gated = new Set(Object.values(strategicResolvers as Record<string, Record<string, unknown>>).flatMap((root) => Object.keys(root)));
    const asked = DOCUMENTS.flatMap(([, document]) => document.definitions.flatMap((node) => (node.kind === 'OperationDefinition' ? node.selectionSet.selections : [])));
    const names = asked.map((field) => (field.kind === 'Field' ? field.name.value : ''));
    expect(names).toHaveLength(DOCUMENTS.length);
    for (const name of names) expect(gated).toContain(name);
  });
});
