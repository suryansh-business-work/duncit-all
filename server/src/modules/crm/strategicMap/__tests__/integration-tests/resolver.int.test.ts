import { ANDHERI, buildIndexes, CITY, contact, find, lead, leadCounts, leadEntity, north, outside, quietCity, viewer } from '../fixtures';
import { buildSchema, getNamedType, graphql, isObjectType, type GraphQLNamedType } from 'graphql';
import type { GraphQLContext } from '@context';
import { contextFor, routesAnswer, switchFlag } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { STRATEGIC_FLAG } from '@modules/crm/strategic/strategic.constants';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicAuditModel, StrategicEntityModel, StrategicShortlistModel } from '@modules/crm/strategic/strategic.model';
import { strategicTypeDefs } from '@modules/crm/strategic/strategic.schema';
import { partnerVenue } from '../fixtures';
import { StrategicMapModel, StrategicMatchModel } from '../../strategicMap.model';
import { strategicMapResolvers } from '../../strategicMap.resolver';
import { strategicMapTypeDefs } from '../../strategicMap.schema';
import { strategicMapService } from '../../strategicMap.service';
import { contactOfMatch } from '../../strategicMap.contact';

/** Who may ask for what, what is written down first, and that every answer fits the published schema. */

jest.mock('../../strategicMap.contact', () => {
  const actual = jest.requireActual('../../strategicMap.contact');
  return { ...actual, contactOfMatch: jest.fn(actual.contactOfMatch) };
});

type Args = Record<string, unknown>;
type Resolver = (parent: unknown, args: Args, ctx: GraphQLContext) => unknown;
const RESOLVERS = strategicMapResolvers as unknown as Record<'Query' | 'Mutation', Record<string, Resolver>>;

/** The call a request makes: a throw and a rejection are the same refusal. */
const call = async (name: string, args: Args, ctx: GraphQLContext): Promise<unknown> => (RESOLVERS.Query[name] ?? RESOLVERS.Mutation[name])(null, args, ctx);

const PHONE = '9811122233';

/** One listed host with a phone, a shortlist and a file, so each refusal is about the caller and nothing else. */
async function world() {
  const lead_id = await lead('VENUE', 'The Barn', ANDHERI);
  const host_lead = await lead('HOST', 'Meera', north(1), contact(PHONE, 'meera@clay.in'));
  await partnerVenue('Doolally Taproom', north(2));
  await syncPartners('VENUE');
  const anchor_id = String((await leadEntity('VENUE', lead_id))._id);
  await find(anchor_id);
  const record_id = String((await leadEntity('HOST', host_lead))._id);
  await strategicMapService.saveShortlist(viewer(), { name: 'First', anchor_id, record_ids: [record_id] });
  const file = await strategicMapService.export(viewer(), anchor_id, 'PDF', null);
  routesAnswer(2400, '600s');
  await StrategicAuditModel.deleteMany({});
  return { anchor_id, record_id, lead_id, base64: file.base64 };
}
type World = Awaited<ReturnType<typeof world>>;
type Operation = [string, (w: World) => Args];
const around = ({ anchor_id }: World) => ({ anchor_id });
const pair = ({ anchor_id, record_id }: World) => ({ anchor_id, record_id });

/** Open to a city admin for their own city. */
const READS: Operation[] = [
  ['strategicNearbyAnchorsTable', () => ({ type: 'VENUE' })],
  ['strategicNearbyMap', around],
  ['strategicNearbyForLead', (w) => ({ lead_type: 'VENUE_LEAD', lead_id: w.lead_id })],
  ['strategicNearbyMatchesTable', around],
  ['strategicNearbyMapPins', around],
  ['strategicNearbyScore', pair],
  ['strategicNearbyShortlists', around],
  ['strategicNearbySettings', () => ({})],
];
/** These answer for a city instead of one record, so they come back empty or the same. */
const CITY_WIDE = ['strategicNearbyAnchorsTable', 'strategicNearbySettings'];
/** Addresses, contacts, files and every change: onboarding and CRM managers only. */
const MANAGERS_ONLY: Operation[] = [
  ['strategicNearbyCentres', around],
  ['strategicNearbyContact', pair],
  ['strategicNearbyAreaUsersTable', around],
  ['strategicNearbyExport', (w) => ({ ...around(w), format: 'XLSX' })],
  ['findStrategicNearby', (w) => ({ input: { anchor_id: w.anchor_id, radius_km: 3 } })],
  ['refreshStrategicNearby', around],
  ['resolveStrategicNearbyCentre', around],
  ['measureStrategicNearby', (w) => ({ anchor_id: w.anchor_id, record_ids: [w.record_id] })],
  ['readStrategicNearbyPdf', (w) => ({ anchor_id: w.anchor_id, base64: w.base64 })],
  ['saveStrategicNearbyShortlist', (w) => ({ input: { name: 'Second', anchor_id: w.anchor_id, record_ids: [w.record_id] } })],
  ['updateStrategicNearbySettings', () => ({ input: { auto_refresh: true, every_days: 2, run_time: '06:00', default_radius_km: 5 } })],
];
const ALL = [...READS, ...MANAGERS_ONLY];

const manager = contextFor(['ONBOARDING_MANAGER']);
const cityAdmin = (city: string | null) => contextFor(['CITY_ADMIN'], { city });
const refused = (code: string) => ({ extensions: expect.objectContaining({ code }) });
const stored = () => Promise.all([StrategicMapModel.find().lean(), StrategicMatchModel.find().lean(), StrategicShortlistModel.find().lean()]);

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

it('has a test here for every query and mutation there is', () => {
  const names = [...Object.keys(RESOLVERS.Query), ...Object.keys(RESOLVERS.Mutation)];
  expect(new Set(ALL.map(([name]) => name))).toEqual(new Set(names));
  expect(ALL).toHaveLength(names.length);
});

describe.each(ALL)('%s', (name, argsOf) => {
  it('refuses a person without the role, a signed-out one, and everybody while the feature is off', async () => {
    const args = argsOf(await world());
    const before = await stored();
    await expect(call(name, args, contextFor(['FINANCE_MANAGER', 'HOST']))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(call(name, args, contextFor(null))).rejects.toMatchObject(refused('UNAUTHENTICATED'));
    await switchFlag(STRATEGIC_FLAG, false);
    await expect(call(name, args, contextFor(['SUPER_ADMIN']))).rejects.toMatchObject(refused('FEATURE_DISABLED'));
    // Somebody outside is not even told that it is switched off.
    await expect(call(name, args, contextFor(['HOST']))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(stored()).resolves.toEqual(before);
    await expect(StrategicAuditModel.countDocuments()).resolves.toBe(0);
  });
});

describe('a city admin', () => {
  it.each(READS)('may read %s in their own city', async (name, argsOf) => {
    await expect(call(name, argsOf(await world()), cityAdmin(CITY))).resolves.toEqual(expect.anything());
  });

  it.each(READS.filter(([name]) => !CITY_WIDE.includes(name)))('is refused %s of another city', async (name, argsOf) => {
    await expect(call(name, argsOf(await world()), cityAdmin('Pune'))).rejects.toMatchObject(refused('FORBIDDEN'));
  });

  it('sees no anchor of another city, and no match that stands outside their own', async () => {
    const w = await world();
    await expect(call('strategicNearbyAnchorsTable', { type: 'VENUE' }, cityAdmin('Pune'))).resolves.toMatchObject({ rows: [], total: 0 });
    await StrategicMatchModel.updateOne({ target_id: w.record_id }, { $set: { city: 'Thane' } });
    await expect(call('strategicNearbyMatchesTable', around(w), cityAdmin(CITY))).resolves.toMatchObject({ rows: [{ name: 'Doolally Taproom' }], total: 1 });
    await StrategicEntityModel.updateOne({ _id: w.record_id }, { $set: { city: 'Thane' } });
    await expect(call('strategicNearbyScore', pair(w), cityAdmin(CITY))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(call('strategicNearbyShortlists', around(w), cityAdmin(CITY))).resolves.toMatchObject([{ records: [] }]);
  });

  it.each(MANAGERS_ONLY)('never reaches %s, not even in their own city', async (name, argsOf) => {
    await expect(call(name, argsOf(await world()), cityAdmin(CITY))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(StrategicAuditModel.countDocuments()).resolves.toBe(0);
  });

  it('never finds a phone in anything they may read', async () => {
    const w = await world();
    for (const [name, argsOf] of READS) expect(JSON.stringify(await call(name, argsOf(w), cityAdmin(CITY)))).not.toContain(PHONE);
    // The same record does give it to a manager.
    expect(JSON.stringify(await call('strategicNearbyContact', pair(w), manager))).toContain(PHONE);
  });

  it('with no city assigned sees nothing', async () => {
    const w = await world();
    await expect(call('strategicNearbyMap', around(w), cityAdmin(null))).rejects.toMatchObject(refused('FORBIDDEN'));
  });
});

describe('the audit log', () => {
  it('holds who did what, and through what', async () => {
    const w = await world();
    const expected = [
      ['strategicNearbyCentres', 'VIEW_ADDRESSES'],
      ['strategicNearbyContact', 'VIEW_CONTACT'],
      ['strategicNearbyAreaUsersTable', 'VIEW_AREA_USERS'],
      ['strategicNearbyExport', 'EXPORT_NEARBY'],
      ['findStrategicNearby', 'FIND_NEARBY'],
      ['refreshStrategicNearby', 'REFRESH_NEARBY'],
      ['resolveStrategicNearbyCentre', 'RESOLVE_CENTRE'],
      ['measureStrategicNearby', 'MEASURE_NEARBY'],
      ['readStrategicNearbyPdf', 'READ_NEARBY_PDF'],
      ['saveStrategicNearbyShortlist', 'SAVE_SHORTLIST'],
      ['updateStrategicNearbySettings', 'UPDATE_NEARBY_SETTINGS'],
    ];
    expect(expected.map(([name]) => name)).toEqual(MANAGERS_ONLY.map(([name]) => name));
    const viaMcp = contextFor(['CRM_MANAGER'], { app: 'mcp-tools' });
    for (const [name, argsOf] of MANAGERS_ONLY) await call(name, argsOf(w), viaMcp);
    const rows = await StrategicAuditModel.find().sort({ _id: 1 }).lean();
    expect(rows.map((row) => [row.action, row.via])).toEqual(expected.map(([, action]) => [action, 'MCP']));
    for (const row of rows) expect(row.actor).toMatchObject({ name: 'Asha Rao' });
  });

  it('that cannot be written keeps the contact and the file closed', async () => {
    const w = await world();
    jest.mocked(contactOfMatch).mockClear();
    jest.spyOn(StrategicAuditModel, 'create').mockRejectedValue(new Error('audit log is away'));
    await expect(call('strategicNearbyContact', pair(w), manager)).rejects.toThrow('audit log is away');
    await expect(call('strategicNearbyExport', { ...around(w), format: 'XLSX' }, manager)).rejects.toThrow('audit log is away');
    expect(contactOfMatch).not.toHaveBeenCalled();
  });
});

describe('every answer', () => {
  /** The published schema, with the few types other modules own cut down to what is used here. */
  const schema = buildSchema(`
    type Query { a: Int } type Mutation { a: Int }
    enum CrmEntityType { HOST_LEAD VENUE_LEAD ECOMM_LEAD CREATOR_LEAD COMMUNITY_LEAD }
    input TableFilterInput { field: String! op: String! value: String values: [String!] }
    input TableQueryInput { search: String page: Int page_size: Int sort_by: String sort_dir: String filters: [TableFilterInput!] }
    input CrmLeadCandidateInput { name: String! phones: [String!] }
    type CrmLeadDuplicateCheck { lead_type: CrmEntityType! is_duplicate: Boolean! }
    ${strategicTypeDefs}
    ${strategicMapTypeDefs}
  `);
  /** Every field of a type, all the way down. */
  const selection = (type: GraphQLNamedType): string =>
    isObjectType(type) ? `{ ${Object.values(type.getFields()).map((field) => `${field.name} ${selection(getNamedType(field.type))}`).join(' ')} }` : '';

  /** The operation asking for everything `name` can answer, its resolver wired to the real one. */
  function ask(name: string, args: Args): string {
    const root = name in RESOLVERS.Query ? schema.getQueryType() : schema.getMutationType();
    const field = root?.getFields()[name];
    if (!root || !field) throw new Error(`${name} is not in the schema`);
    field.resolve = (_parent, given, ctx) => call(name, given as Args, ctx as GraphQLContext);
    const given = field.args.filter((arg) => arg.name in args);
    const declared = given.length > 0 ? `(${given.map((arg) => `$${arg.name}: ${String(arg.type)}`).join(', ')})` : '';
    const passed = given.length > 0 ? `(${given.map((arg) => `${arg.name}: $${arg.name}`).join(', ')})` : '';
    return `${root.name.toLowerCase()} Ask${declared} { ${name}${passed} ${selection(getNamedType(field.type))} }`;
  }

  it.each(ALL)('of %s fits the published schema in full', async (name, argsOf) => {
    const args = argsOf(await world());
    const { data, errors } = await graphql({ schema, source: ask(name, args), variableValues: args, contextValue: manager });
    expect(errors).toBeUndefined();
    expect(data?.[name]).toEqual(expect.anything());
  });
});

it('adds no lead through any of it, and asks no AI', async () => {
  const w = await world();
  const before = await leadCounts();
  for (const [name, argsOf] of ALL) await call(name, argsOf(w), manager);
  await expect(leadCounts()).resolves.toEqual(before);
  for (const service of [outside.ai, outside.serperReady, outside.web]) expect(service).not.toHaveBeenCalled();
});

it('passes on the address asked for and the wish to read Instagram again', async () => {
  const w = await world();
  await expect(call('resolveStrategicNearbyCentre', { anchor_id: w.anchor_id, centre_key: 'crm-area' }, manager)).resolves.toMatchObject({ resolved: false, centre: null });
  await expect(call('resolveStrategicNearbyCentre', { anchor_id: w.anchor_id, centre_key: 'nothing' }, manager)).rejects.toThrow('no longer on this record');
  await expect(call('strategicNearbyCentres', { anchor_id: w.anchor_id, refresh: true }, manager)).resolves.toMatchObject({ instagram: { status: 'NONE' } });
});
