import { ACTOR, candidate, configOf, connection, contextFor, hostLead, jobAt, person, placed, quietWorld, strategicOn, switchFlag, USER_ID, viewer } from '../fixtures.upper';
import { buildSchema, getNamedType, graphql, isObjectType, type GraphQLNamedType } from 'graphql';
import type { GraphQLContext } from '@context';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { DEFAULT_WEIGHTS, STRATEGIC_FLAG } from '../../strategic.constants';
import { StrategicAuditModel, StrategicEntityModel, StrategicJobModel } from '../../strategic.model';
import * as profiles from '../../strategic.profile';
import { strategicResolvers } from '../../strategic.resolver';
import { saveSchedule } from '../../strategic.schedule';
import { strategicTypeDefs } from '../../strategic.schema';
import { shortlistService } from '../../strategic.shortlist';

type Args = Record<string, unknown>;
type Resolver = (parent: unknown, args: Args, ctx: GraphQLContext) => unknown;
const RESOLVERS = strategicResolvers as unknown as Record<'Query' | 'Mutation', Record<string, Resolver>>;

/** The call a request makes: a throw and a rejection are the same refusal. */
const call = async (name: string, args: Args, ctx: GraphQLContext): Promise<unknown> => (RESOLVERS.Query[name] ?? RESOLVERS.Mutation[name])(null, args, ctx);

/** One anchor with everything around it, so each refusal is about the caller and nothing else. */
async function world() {
  await person('Asha', ['ONBOARDING_MANAGER'], { id: USER_ID });
  const onboarded = { onboarding_status: 'ONBOARDED' };
  const anchor = await placed('VENUE', 'The Barn', 0, onboarded);
  const found = await candidate('Meera', { phones: ['9811122233'] });
  const target = await placed('HOST', 'Meera', 1, { candidate_id: String(found._id) });
  const other = await placed('VENUE', 'The Loft', 2, onboarded);
  const [anchor_id, target_id] = [String(anchor._id), String(target._id)];
  await connection(anchor, target);
  const [running, failed] = [await jobAt(anchor, 'PLAN'), await jobAt(target, 'PLAN', { status: 'FAILED' })];
  const schedule = await saveSchedule(other, 7, configOf(), ACTOR);
  const shortlist = await shortlistService.save(viewer(), { name: 'First', anchor_id, entity_ids: [target_id] });
  await StrategicAuditModel.deleteMany({});
  return { anchor_id, target_id, other_id: String(other._id), running_id: String(running._id), failed_id: String(failed._id), schedule_id: String(schedule._id), shortlist_id: shortlist.id, lead_id: await hostLead('Ravi') };
}
type World = Awaited<ReturnType<typeof world>>;
type Operation = [string, (w: World) => Args];
const pair = ({ anchor_id, target_id }: World) => ({ anchor_id, target_id });

/** Open to a city admin for their own city. */
const READS: Operation[] = [
  ['strategicAnchorsTable', () => ({ type: 'VENUE' })],
  ['strategicEntity', (w) => ({ id: w.anchor_id })],
  ['strategicResearchJob', (w) => ({ id: w.running_id })],
  ['strategicResearchJobs', (w) => ({ anchor_id: w.anchor_id })],
  ['strategicResultsTable', (w) => ({ anchor_id: w.anchor_id })],
  ['strategicMapNetwork', (w) => ({ anchor_id: w.anchor_id })],
  ['strategicScoreEvidence', pair],
  ['strategicLeadNetwork', (w) => ({ type: 'HOST', lead_id: w.lead_id })],
  ['strategicUserNetwork', () => ({ user_id: USER_ID })],
  ['strategicSettings', () => ({})],
  ['strategicShortlists', (w) => ({ anchor_id: w.anchor_id })],
];
/** These three answer for a city instead of one record, so they come back empty or the same. */
const CITY_WIDE = ['strategicAnchorsTable', 'strategicUserNetwork', 'strategicSettings'];
/** Contacts, files, schedules and every change: onboarding and CRM managers only. */
const MANAGERS_ONLY: Operation[] = [
  ['strategicContact', (w) => ({ id: w.target_id })],
  ['strategicSchedules', () => ({})],
  ['strategicDuplicates', () => ({ type: 'HOST', input: { name: 'Clay', phones: ['9811122233'] } })],
  ['strategicExport', (w) => ({ anchor_id: w.anchor_id, format: 'XLSX' })],
  ['resolveStrategicLocation', (w) => ({ id: w.anchor_id })],
  ['startStrategicResearch', (w) => ({ anchor_ids: [w.other_id], input: { targets: ['HOST'] } })],
  ['cancelStrategicResearch', (w) => ({ id: w.running_id })],
  ['retryStrategicResearch', (w) => ({ id: w.failed_id })],
  ['refreshStrategicResearch', (w) => ({ anchor_id: w.other_id })],
  ['scheduleStrategicResearch', (w) => ({ anchor_id: w.anchor_id, every_days: 30, input: { targets: ['HOST'] } })],
  ['deleteStrategicSchedule', (w) => ({ id: w.schedule_id })],
  ['calculateStrategicCompatibility', pair],
  ['refreshStrategicRoute', pair],
  ['syncStrategicCrm', (w) => ({ id: w.target_id })],
  ['saveStrategicShortlist', (w) => ({ input: { name: 'Second', anchor_id: w.anchor_id, entity_ids: [w.target_id] } })],
  ['deleteStrategicShortlist', (w) => ({ id: w.shortlist_id })],
  ['updateStrategicSettings', () => ({ input: DEFAULT_WEIGHTS })],
];
const ALL = [...READS, ...MANAGERS_ONLY];

const manager = contextFor(['ONBOARDING_MANAGER']);
const cityAdmin = (city: string | null) => contextFor(['CITY_ADMIN'], { city });
const refused = (code: string) => ({ extensions: expect.objectContaining({ code }) });

beforeEach(async () => {
  quietWorld();
  leadStageService.forget('HOST_LEAD');
  await strategicOn();
});
afterEach(() => jest.restoreAllMocks());

it('has a test here for every query and mutation there is', () => {
  const names = [...Object.keys(RESOLVERS.Query), ...Object.keys(RESOLVERS.Mutation)];
  expect(new Set(ALL.map(([name]) => name))).toEqual(new Set(names));
  expect(ALL).toHaveLength(names.length);
});

describe.each(ALL)('%s', (name, argsOf) => {
  it('refuses a person without the role, a signed-out one, and everybody while the feature is off', async () => {
    const args = argsOf(await world());
    const jobs = await StrategicJobModel.find().lean();
    await expect(call(name, args, contextFor(['FINANCE_MANAGER', 'HOST']))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(call(name, args, contextFor(null))).rejects.toMatchObject(refused('UNAUTHENTICATED'));
    await switchFlag(STRATEGIC_FLAG, false);
    await expect(call(name, args, contextFor(['SUPER_ADMIN']))).rejects.toMatchObject(refused('FEATURE_DISABLED'));
    // Somebody outside is not even told that it is switched off.
    await expect(call(name, args, contextFor(['HOST']))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(call(name, args, contextFor(null))).rejects.toMatchObject(refused('UNAUTHENTICATED'));
    await expect(StrategicJobModel.find().lean()).resolves.toEqual(jobs);
    await expect(StrategicAuditModel.countDocuments()).resolves.toBe(0);
  });
});

describe('a city admin', () => {
  it.each(READS)('may read %s in their own city', async (name, argsOf) => {
    await expect(call(name, argsOf(await world()), cityAdmin('Bengaluru'))).resolves.toEqual(expect.anything());
  });

  it.each(READS.filter(([name]) => !CITY_WIDE.includes(name)))('is refused %s of another city', async (name, argsOf) => {
    await expect(call(name, argsOf(await world()), cityAdmin('Pune'))).rejects.toMatchObject(refused('FORBIDDEN'));
  });

  it('sees no anchor of another city, and no score or result that reaches outside their own', async () => {
    const w = await world();
    await expect(call('strategicAnchorsTable', { type: 'VENUE' }, cityAdmin('Pune'))).resolves.toMatchObject({ rows: [], total: 0 });
    await StrategicEntityModel.updateOne({ _id: w.target_id }, { $set: { city: 'Pune' } });
    await expect(call('strategicScoreEvidence', pair(w), cityAdmin('Bengaluru'))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(call('strategicResultsTable', { anchor_id: w.anchor_id }, cityAdmin('Bengaluru'))).resolves.toMatchObject({ rows: [], total: 0 });
  });

  it.each(MANAGERS_ONLY)('never reaches %s, not even in their own city', async (name, argsOf) => {
    await expect(call(name, argsOf(await world()), cityAdmin('Bengaluru'))).rejects.toMatchObject(refused('FORBIDDEN'));
    await expect(StrategicAuditModel.countDocuments()).resolves.toBe(0);
  });

  it('never finds a phone in anything they may read', async () => {
    const w = await world();
    for (const [name, argsOf] of READS) expect(JSON.stringify(await call(name, argsOf(w), cityAdmin('Bengaluru')))).not.toContain('9811122233');
    // The same record does give it to a manager.
    expect(JSON.stringify(await call('strategicContact', { id: w.target_id }, manager))).toContain('9811122233');
  });

  it('with no city assigned sees nothing', async () => {
    await expect(call('strategicSettings', {}, cityAdmin(null))).rejects.toMatchObject(refused('FORBIDDEN'));
  });
});

describe('the audit log', () => {
  it('holds who opened a contact or a file, and through what, before they get it', async () => {
    const w = await world();
    await call('strategicContact', { id: w.target_id }, contextFor(['CRM_MANAGER'], { app: 'mcp-tools' }));
    await call('strategicExport', { anchor_id: w.anchor_id, job_id: w.running_id, format: 'PDF' }, manager);
    expect(await StrategicAuditModel.find().sort({ _id: 1 }).lean()).toMatchObject([
      { action: 'VIEW_CONTACT', entity_id: w.target_id, actor: ACTOR, via: 'MCP' },
      { action: 'EXPORT', entity_id: w.anchor_id, actor: ACTOR, via: 'MANUAL' },
    ]);
  });

  it('that cannot be written keeps the contact and the file closed', async () => {
    const w = await world();
    jest.spyOn(StrategicAuditModel, 'create').mockRejectedValue(new Error('audit log is away'));
    const contacts = jest.spyOn(profiles, 'contactsOf');
    await expect(call('strategicContact', { id: w.target_id }, manager)).rejects.toThrow('audit log is away');
    await expect(call('strategicExport', { anchor_id: w.anchor_id, format: 'XLSX' }, manager)).rejects.toThrow('audit log is away');
    expect(contacts).not.toHaveBeenCalled();
  });
});

describe('every answer', () => {
  /** The published schema, with the few types other modules own cut down to what is used here. */
  const schema = buildSchema(`
    type Query { a: Int } type Mutation { a: Int }
    enum CrmEntityType { HOST_LEAD VENUE_LEAD COMMUNITY_LEAD }
    input TableFilterInput { field: String! op: String! value: String values: [String!] }
    input TableQueryInput { search: String page: Int page_size: Int sort_by: String sort_dir: String filters: [TableFilterInput!] }
    input CrmLeadCandidateInput { name: String! phones: [String!] }
    type CrmLeadDuplicateCheck { lead_type: CrmEntityType! is_duplicate: Boolean! }
    ${strategicTypeDefs}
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

describe('the optional arguments', () => {
  it('are passed on when given', async () => {
    const w = await world();
    await expect(call('strategicResultsTable', { anchor_id: w.anchor_id }, manager)).resolves.toMatchObject({ total: 1 });
    await expect(call('strategicResultsTable', { anchor_id: w.anchor_id, job_id: w.running_id }, manager)).resolves.toMatchObject({ rows: [], total: 0 });
    await expect(call('strategicMapNetwork', { anchor_id: w.anchor_id, job_id: w.running_id }, manager)).resolves.toMatchObject({ nodes: [], total: 0 });
    await call('retryStrategicResearch', { id: w.failed_id }, manager);
    await call('cancelStrategicResearch', { id: w.failed_id }, manager);
    await call('refreshStrategicResearch', { anchor_id: w.target_id }, manager);
    await expect(call('strategicResearchJobs', { anchor_id: w.target_id }, manager)).resolves.toHaveLength(2);
    await expect(call('strategicResearchJobs', { anchor_id: w.target_id, limit: 1 }, manager)).resolves.toHaveLength(1);
    await expect(call('refreshStrategicResearch', { anchor_id: w.other_id, target_id: w.target_id }, manager)).resolves.toMatchObject({ only_entity_id: w.target_id });
  });
});
