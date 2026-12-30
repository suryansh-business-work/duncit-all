jest.mock('../../tools/uploads/download-file.store', () => ({ ...jest.requireActual('../../tools/uploads/download-file.store'), storeDownload: jest.fn() }));

import { validate, type DocumentNode } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { MAP_LIMITS } from '@modules/crm/strategicMap/strategicMap.constants';
import { strategicMapResolvers } from '@modules/crm/strategicMap/strategicMap.resolver';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor } from '../../server/mcp.server';
import { CURATED_TOOLS } from '../../tools/curated';
import * as nearby from '../../tools/onboarding/strategic-nearby.tools';
import { storeDownload } from '../../tools/uploads/download-file.store';
import { toolContext, type FakeContext } from './fixtures';

/**
 * Strategic Nearby Mapping on MCP. The tools run the portal's own operations,
 * so roles, the city rule and the radius are the API's to enforce; checked here
 * is what the tools add: whose list it is, exact inputs, and the right call.
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const { schema } = getCatalog();

const DOCUMENTS: Array<[string, DocumentNode]> = [
  ['OF_LEAD', nearby.NEARBY_OF_LEAD],
  ['MAP', nearby.NEARBY_MAP],
  ['MATCHES', nearby.NEARBY_MATCHES],
  ['CENTRES', nearby.NEARBY_CENTRES],
  ['SCORE', nearby.NEARBY_SCORE],
  ['EXPORT', nearby.NEARBY_EXPORT],
  ['RESOLVE', nearby.NEARBY_RESOLVE],
  ['FIND', nearby.NEARBY_FIND],
  ['REFRESH', nearby.NEARBY_REFRESH],
  ['MEASURE', nearby.NEARBY_MEASURE],
  ['SHORTLIST', nearby.NEARBY_SHORTLIST],
  ['ANCHORS', nearby.NEARBY_ANCHORS],
  ['AREA_USERS', nearby.NEARBY_AREA_USERS],
];

const ANCHOR = '64b7f0c2a1e4c9d3f0a1c001';
const RECORD = '64b7f0c2a1e4c9d3f0a1c002';
const LEAD = '64b7f0c2a1e4c9d3f0a1c003';

const toolNamed = (name: string) => CURATED_TOOLS.find((each) => each.name === name);
let context: FakeContext;
const run = async (name: string, args: Record<string, unknown>) => {
  const tool = toolNamed(name);
  if (!tool) throw new Error(`${name} is not curated`);
  return tool.run(context, args);
};
/** What the API answers, by the field that was asked. */
const serve = (answers: Record<string, unknown>) => context.execute.mockResolvedValue({ data: answers });

beforeEach(() => {
  context = toolContext({ endpoint: 'onboarding' });
});

/** The tools about one record: name → [risk, asks Google, the least it can be called with beside whose list it is] */
const TOOLS: Record<string, [string, boolean, Record<string, unknown>]> = {
  strategic_resolve_mapping_centre: ['WRITE', true, {}],
  strategic_find_nearby_records: ['WRITE', true, {}],
  strategic_get_mapping_results: ['READ', false, {}],
  strategic_calculate_distance: ['WRITE', true, { record_ids: [RECORD] }],
  strategic_calculate_rule_compatibility: ['READ', false, { record_id: RECORD }],
  strategic_save_shortlist: ['WRITE', false, { name: 'June', record_ids: [RECORD] }],
  strategic_refresh_mapping: ['WRITE', true, {}],
  strategic_export_mapping: ['READ', false, {}],
  strategic_get_area_users: ['READ', false, {}],
};
const ZONES = 'strategic_list_zone_readiness';

describe('the nearby mapping tools', () => {
  it('are these ten', () => {
    expect(nearby.STRATEGIC_NEARBY_TOOLS.map((tool) => tool.name).sort()).toEqual([...Object.keys(TOOLS), ZONES].sort());
  });

  it.each([...Object.entries(TOOLS), [ZONES, ['READ', false, {}] as [string, boolean, Record<string, unknown>]] as const])('%s has the right risk and connectors, and says when it asks Google', (name, [risk, outward]) => {
    const tool = toolNamed(name);
    expect(tool).toMatchObject({ category: 'onboarding', risk, confirm: false, listedOn: [GATEWAY_ENDPOINT, 'onboarding', 'crm'] });
    expect(Boolean(tool?.outward)).toBe(outward);
    expect(tool?.description).toContain(`[Onboarding · ${risk === 'READ' ? 'Read-only' : 'Writes data'}]`);
  });

  it.each(DOCUMENTS)('%s is valid against the served schema', (_name, document) => {
    expect(validate(schema, document)).toEqual([]);
  });

  it('are explained first to the connectors that have them, apart from the AI discovery', () => {
    expect(instructionsFor('onboarding')).toContain('needs no AI and never adds a lead');
    expect(instructionsFor('crm')).toContain('External Lead Discovery is separate');
  });

  it('never hand out a phone or an email in a list', () => {
    for (const [, document] of DOCUMENTS) expect(JSON.stringify(document)).not.toMatch(/"(phone|email|whatsapp|contacts)"/);
  });

  it('are served by the switched and role-checked operations of the console', () => {
    const gated = new Set(Object.values(strategicMapResolvers as Record<string, Record<string, unknown>>).flatMap((root) => Object.keys(root)));
    for (const [, document] of DOCUMENTS) {
      for (const node of document.definitions) {
        const fields = node.kind === 'OperationDefinition' ? node.selectionSet.selections : [];
        expect(fields).toHaveLength(1);
        for (const field of fields) expect(gated).toContain(field.kind === 'Field' ? field.name.value : '');
      }
    }
  });
});

describe('whose list it is', () => {
  it('opens the list of a CRM lead by its type and id', async () => {
    serve({ strategicNearbyForLead: { anchor: { id: ANCHOR } }, refreshStrategicNearby: { status: 'READY' } });
    await expect(run('strategic_refresh_mapping', { lead_type: 'VENUE_LEAD', lead_id: LEAD })).resolves.toEqual({ status: 'READY' });
    expect(context.execute.mock.calls).toEqual([
      [nearby.NEARBY_OF_LEAD, { lead_type: 'VENUE_LEAD', lead_id: LEAD }],
      [nearby.NEARBY_REFRESH, { anchor_id: ANCHOR }],
    ]);
  });

  it('stops when the lead cannot be opened', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run('strategic_refresh_mapping', { lead_type: 'HOST_LEAD', lead_id: LEAD })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(context.execute).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(TOOLS))('%s refuses nobody, half a lead, and both, before the API is asked', async (name, [, , least]) => {
    for (const who of [{}, { lead_type: 'HOST_LEAD' }, { lead_id: LEAD }, { anchor_id: ANCHOR, lead_id: LEAD }, { anchor_id: ANCHOR, lead_type: 'HOST_LEAD' }, { anchor_id: ANCHOR, lead_type: 'HOST_LEAD', lead_id: LEAD }]) {
      await expect(run(name, { ...least, ...who })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    }
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('making a list', () => {
  it('lists the addresses and resolves the chosen one', async () => {
    const centres = { anchor: { id: ANCHOR }, options: [{ key: 'crm' }], instagram: { handle: 'clay', status: 'READ', message: '' } };
    serve({ strategicNearbyCentres: centres, resolveStrategicNearbyCentre: { resolved: true, centre: { key: 'crm' } } });
    await expect(run('strategic_resolve_mapping_centre', { anchor_id: ANCHOR, centre_key: 'crm', refresh_instagram: true })).resolves.toEqual({ ...centres, resolved: true, centre: { key: 'crm' } });
    expect(context.execute.mock.calls).toEqual([
      [nearby.NEARBY_CENTRES, { anchor_id: ANCHOR, refresh: true }],
      [nearby.NEARBY_RESOLVE, { anchor_id: ANCHOR, centre_key: 'crm' }],
    ]);
  });

  it('says when nothing could be placed', async () => {
    serve({ strategicNearbyCentres: { options: [] }, resolveStrategicNearbyCentre: { resolved: false, centre: null } });
    await expect(run('strategic_resolve_mapping_centre', { anchor_id: ANCHOR })).resolves.toEqual({ options: [], resolved: false, centre: null });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_RESOLVE, { anchor_id: ANCHOR });
  });

  it('sends the radius the person chose, and leaves out what they did not say', async () => {
    serve({ findStrategicNearby: { total: 3 } });
    await expect(run('strategic_find_nearby_records', { anchor_id: ANCHOR, centre_key: 'event-1', radius_km: 12.5, types: ['VENUE'], category_ids: [RECORD] })).resolves.toEqual({ total: 3 });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_FIND, { input: { anchor_id: ANCHOR, centre_key: 'event-1', radius_km: 12.5, types: ['VENUE'], category_ids: [RECORD] } });
    await run('strategic_find_nearby_records', { anchor_id: ANCHOR });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_FIND, { input: { anchor_id: ANCHOR } });
  });

  it.each([
    ['too wide a circle', 'strategic_find_nearby_records', { radius_km: MAP_LIMITS.radiusKm.max + 1 }],
    ['too small a circle', 'strategic_find_nearby_records', { radius_km: 0.4 }],
    ['nobody to look for', 'strategic_find_nearby_records', { types: [] }],
    ['a type that is not mapped', 'strategic_find_nearby_records', { types: ['BRAND'] }],
    ['a typed address', 'strategic_find_nearby_records', { address: 'Andheri West' }],
    ['more places than one Google request takes', 'strategic_calculate_distance', { record_ids: Array.from({ length: 26 }, () => RECORD) }],
    ['a place that is not an id', 'strategic_calculate_distance', { record_ids: ['Doolally'] }],
    ['a shortlist without a name', 'strategic_save_shortlist', { name: ' ', record_ids: [RECORD] }],
    ['an empty shortlist', 'strategic_save_shortlist', { name: 'June', record_ids: [] }],
    ['a page that is too long', 'strategic_get_mapping_results', { page_size: 101 }],
    ['a format there is none of', 'strategic_export_mapping', { format: 'CSV' }],
  ])('refuses %s before the API is asked', async (_case, name, args) => {
    await expect(run(name, { anchor_id: ANCHOR, ...args })).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });

  it('measures, scores and shortlists chosen rows', async () => {
    serve({ measureStrategicNearby: { matches: [], notes: ['no route'] }, strategicNearbyScore: { score: 71 }, saveStrategicNearbyShortlist: { id: LEAD } });
    await expect(run('strategic_calculate_distance', { anchor_id: ANCHOR, record_ids: [RECORD] })).resolves.toEqual({ matches: [], notes: ['no route'] });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_MEASURE, { anchor_id: ANCHOR, record_ids: [RECORD] });
    await expect(run('strategic_calculate_rule_compatibility', { anchor_id: ANCHOR, record_id: RECORD })).resolves.toEqual({ score: 71 });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_SCORE, { anchor_id: ANCHOR, record_id: RECORD });
    await expect(run('strategic_save_shortlist', { anchor_id: ANCHOR, id: LEAD, name: ' June ', record_ids: [RECORD], note: 'Call first' })).resolves.toEqual({ id: LEAD });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_SHORTLIST, { input: { anchor_id: ANCHOR, id: LEAD, name: 'June', record_ids: [RECORD], note: 'Call first' } });
    await run('strategic_save_shortlist', { anchor_id: ANCHOR, name: 'June', record_ids: [RECORD] });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_SHORTLIST, { input: { anchor_id: ANCHOR, name: 'June', record_ids: [RECORD] } });
  });
});

describe('reading a list', () => {
  const PLAIN = { lead_type_filter: 'VENUE', category: 'Cafe', min_quality_score: 60, crm_status: 'Contacted', onboarding_status: 'NOT_ONBOARDED', in_progress: true, max_distance_km: 3 } as const;
  const TABLE = [
    { field: 'entity_type', op: 'eq', value: 'VENUE' },
    { field: 'category', op: 'eq', value: 'Cafe' },
    { field: 'quality_score', op: 'gte', value: '60' },
    { field: 'crm_status', op: 'eq', value: 'Contacted' },
    { field: 'onboarding_status', op: 'eq', value: 'NOT_ONBOARDED' },
    { field: 'in_progress', op: 'is_true' },
    { field: 'distance_km', op: 'lte', value: '3' },
  ];

  it('turns plain filters into the table’s own: zero counts, false is asked, nothing is none', () => {
    expect(nearby.nearbyFilters(PLAIN)).toEqual(TABLE);
    expect(nearby.nearbyFilters({ min_quality_score: 0, in_progress: false })).toEqual([
      { field: 'quality_score', op: 'gte', value: '0' },
      { field: 'in_progress', op: 'is_false' },
    ]);
    expect(nearby.nearbyFilters({})).toEqual([]);
  });

  it.each([
    ['COMPATIBILITY', 'compatibility_score', 'desc'],
    ['DISTANCE', 'distance_km', 'asc'],
    ['QUALITY', 'quality_score', 'desc'],
  ])('answers with the list and its rows by %s', async (sort, sort_by, sort_dir) => {
    serve({ strategicNearbyMap: { radius_km: 5 }, strategicNearbyMatchesTable: { total: 1, rows: [{ name: 'Barn' }] } });
    await expect(run('strategic_get_mapping_results', { anchor_id: ANCHOR, search: ' barn ', page: 2, page_size: 50, sort, ...PLAIN })).resolves.toEqual({
      list: { radius_km: 5 },
      matches: { total: 1, rows: [{ name: 'Barn' }] },
    });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_MAP, { anchor_id: ANCHOR });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_MATCHES, { anchor_id: ANCHOR, query: { search: 'barn', page: 2, page_size: 50, sort_by, sort_dir, filters: TABLE } });
  });

  it('reads the best first page when nothing else is said', async () => {
    serve({ strategicNearbyMap: {}, strategicNearbyMatchesTable: {} });
    await run('strategic_get_mapping_results', { anchor_id: ANCHOR });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_MATCHES, { anchor_id: ANCHOR, query: { page: 1, page_size: 25, sort_by: 'compatibility_score', sort_dir: 'desc', filters: [] } });
  });
});

describe('how ready the zones are', () => {
  it.each([
    [undefined, 'level', 'desc'],
    ['USERS', 'users', 'desc'],
    ['NAME', 'name', 'asc'],
  ])('lists the anchors sorted by %s, the readiest first unless asked otherwise', async (sort, sort_by, sort_dir) => {
    serve({ strategicNearbyAnchorsTable: { total: 1, rows: [{ level: 9, users: 120 }] } });
    await expect(run(ZONES, { type: 'VENUE', ...(sort ? { sort } : {}) })).resolves.toEqual({ total: 1, rows: [{ level: 9, users: 120 }] });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_ANCHORS, { type: 'VENUE', query: { page: 1, page_size: 25, sort_by, sort_dir, filters: [] } });
  });

  it('asks only for zones at least as ready as named, by the table’s own filter', async () => {
    serve({ strategicNearbyAnchorsTable: { total: 0, rows: [] } });
    await run(ZONES, { type: 'HOST', search: ' meera ', min_level: 9, page: 2, page_size: 10 });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_ANCHORS, {
      type: 'HOST',
      query: { search: 'meera', page: 2, page_size: 10, sort_by: 'level', sort_dir: 'desc', filters: [{ field: 'level', op: 'gte', value: '9' }] },
    });
  });

  it.each([
    ['no type', {}],
    ['a type with no list', { type: 'BRAND' }],
    ['a level below the scale', { type: 'VENUE', min_level: 0 }],
    ['a level above the scale', { type: 'VENUE', min_level: 13 }],
    ['an order there is none of', { type: 'VENUE', sort: 'DISTANCE' }],
  ])('refuses %s before the API is asked', async (_case, args) => {
    await expect(run(ZONES, args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('the members of a zone', () => {
  const NAME = 'strategic_get_area_users';

  it('reads the first page of everybody counted', async () => {
    serve({ strategicNearbyAreaUsersTable: { total: 1, rows: [{ name: 'Bina Shah', booked: true }] } });
    await expect(run(NAME, { anchor_id: ANCHOR })).resolves.toEqual({ total: 1, rows: [{ name: 'Bina Shah', booked: true }] });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_AREA_USERS, { anchor_id: ANCHOR, query: { page: 1, page_size: 25, filters: [] } });
  });

  it('narrows to those who booked, or did not pick the area, around a CRM lead', async () => {
    serve({ strategicNearbyForLead: { anchor: { id: ANCHOR } }, strategicNearbyAreaUsersTable: { total: 0, rows: [] } });
    await run(NAME, { lead_type: 'VENUE_LEAD', lead_id: LEAD, search: ' bina ', booked: true, selected: false, page: 3 });
    expect(context.execute).toHaveBeenLastCalledWith(nearby.NEARBY_AREA_USERS, {
      anchor_id: ANCHOR,
      query: { search: 'bina', page: 3, page_size: 25, filters: [{ field: 'booked', op: 'is_true' }, { field: 'selected', op: 'is_false' }] },
    });
  });

  it('says it is for staff, is recorded, and is no permission to message', () => {
    const { description } = toolNamed(NAME) as { description: string };
    expect(description).toContain('audit log');
    expect(description).toContain('never permission to message');
    expect(description).toContain('For onboarding and CRM staff only');
  });

  it('passes on a refusal instead of an empty list', async () => {
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run(NAME, { anchor_id: ANCHOR })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});

describe('strategic_export_mapping', () => {
  const file = { filename: 'nearby-the-barn.pdf', mime_type: 'application/pdf', base64: 'JVBERi0=', count: 12, total: 14 };
  const stored = { url: 'https://mcp.duncit.test/d/1', expires_at: '2026-12-19T10:10:00.000Z', file_name: file.filename, mime: file.mime_type, bytes: 5 };

  it('answers with a private link and the counts, never the bytes', async () => {
    serve({ strategicNearbyExport: file });
    jest.mocked(storeDownload).mockResolvedValue(stored);
    const answer = await run('strategic_export_mapping', { anchor_id: ANCHOR, in_progress: false });
    expect(context.execute).toHaveBeenCalledWith(nearby.NEARBY_EXPORT, { anchor_id: ANCHOR, format: 'PDF', query: { filters: [{ field: 'in_progress', op: 'is_false' }] } });
    expect(storeDownload).toHaveBeenCalledWith({ fileName: file.filename, mime: file.mime_type, base64: file.base64 });
    expect(answer).toEqual({ summary: `${file.filename} is ready: the link saves it until ${stored.expires_at}.`, count: 12, total: 14, ...stored });
    expect(JSON.stringify(answer)).not.toContain(file.base64);
  });

  it('stores nothing when the export was refused', async () => {
    jest.mocked(storeDownload).mockClear();
    context.execute.mockResolvedValue({ data: null, errors: [{ message: 'Access Denied', extensions: { code: 'FORBIDDEN' } }] });
    await expect(run('strategic_export_mapping', { anchor_id: ANCHOR, format: 'XLSX' })).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(storeDownload).not.toHaveBeenCalled();
  });
});
