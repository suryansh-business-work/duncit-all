jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { CommunityLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { syncPartners } from '../../strategic.entities';
import { categoryFilter, inCategory } from '../../strategic.category';
import { connectKnown, knownAround, partnersNear } from '../../strategic.internal';
import { StrategicEntityModel, StrategicRelationModel, type StrategicEntityDoc } from '../../strategic.model';
import {
  AREA,
  CENTRE,
  CITY,
  config,
  entityDoc,
  geocodeAnswer,
  jsonResponse,
  kmNorth,
  newId,
  seedCategory,
  seedCity,
  seedEntity,
  seedHost,
  seedPod,
  seedVenue,
} from '../fixtures.lower';

/** What Duncit already holds around an anchor: its partners and CRM leads inside the radius, before any public search. */

const env = getRuntimeEnvValue as jest.Mock;
let fetchSpy: jest.SpyInstance;

const maps = (km: number) => `https://www.google.com/maps/search/?api=1&query=${kmNorth(km).lat},${kmNorth(km).lng}`;
const venueLead = (venue_name: string, over: Record<string, unknown> = {}) =>
  VenueLeadModel.create({ venue_name, city: CITY, full_address: 'Somewhere', ...over });
/** Name and distance of everybody connected to the anchor, nearest first. */
async function connected(anchor: StrategicEntityDoc) {
  const id = String(anchor._id);
  const rows = await StrategicRelationModel.find({ $or: [{ a_id: id }, { b_id: id }] })
    .sort({ distance_km: 1 })
    .lean();
  return Promise.all(rows.map(async (row) => [(await StrategicEntityModel.findById(row.a_id === id ? row.b_id : row.a_id).lean())?.name, row.distance_km]));
}

beforeEach(() => {
  env.mockResolvedValue('');
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('unexpected network call')));
});
afterEach(() => fetchSpy.mockRestore());

describe('partnersNear', () => {
  it('lists partners inside the radius, nearest first, and no lead or other kind', async () => {
    await seedVenue({ venue_name: 'Two', ...kmNorth(2) });
    await seedVenue({ venue_name: 'One', ...kmNorth(1) });
    await seedVenue({ venue_name: 'Six', ...kmNorth(6) });
    await seedVenue({ venue_name: 'Applied', ...kmNorth(3), status: 'SUBMITTED' });
    await syncPartners('VENUE');
    await seedEntity('VENUE', { name: 'Just a lead' });
    await seedEntity('HOST', { name: 'A host', onboarding_status: 'ONBOARDED' });
    expect((await partnersNear('VENUE', CENTRE, 5)).map((row) => row.name)).toEqual(['One', 'Two', 'Applied']);
  });
});

describe('connectKnown', () => {
  it('a host anchor with a 5 km search connects the venues and leads Duncit already holds around it', async () => {
    await seedCity();
    await seedVenue({ venue_name: 'Near Barn', ...kmNorth(1) });
    await seedVenue({ venue_name: 'Far Barn', ...kmNorth(6) });
    await venueLead('Pinned Cafe', { map_link: maps(2) });
    await venueLead('Area Cafe', { area: AREA });
    await venueLead('City Cafe');
    await venueLead('Far Cafe', { map_link: maps(7) });
    const anchor = await seedEntity('HOST');
    expect(await connectKnown('VENUE', anchor, config(), 'job-1')).toEqual({ from_partners: 1, from_crm: 2 });
    // A lead placed by its city alone is somewhere in the city, not inside a radius.
    expect(await connected(anchor)).toEqual([
      ['Near Barn', 1],
      ['Area Cafe', 1.11],
      ['Pinned Cafe', 2],
    ]);
  });

  it('works for hosts and communities too, and never connects the anchor to itself', async () => {
    await seedCity();
    const { id, user_id } = await seedHost();
    await seedPod({ pod_hosts_id: [user_id], venue_id: await seedVenue({ ...kmNorth(2) }) });
    await HostLeadModel.create({ host_name: 'Meera', city: CITY, area: AREA });
    await CommunityLeadModel.create({ community_name: 'Potters', city: CITY, area: AREA });
    await syncPartners('HOST');
    const anchor = (await StrategicEntityModel.findOne({ partner_id: id }).lean()) as StrategicEntityDoc;
    expect(await connectKnown('HOST', anchor, config(), 'job-1')).toEqual({ from_partners: 0, from_crm: 1 });
    expect(await connectKnown('COMMUNITY', anchor, config(), 'job-1')).toEqual({ from_partners: 0, from_crm: 1 });
    expect((await connected(anchor)).map(([name]) => name).sort()).toEqual(['Meera', 'Potters']);
  });

  it('a lead that is really a partner is listed once, as the partner', async () => {
    await seedVenue({ ...kmNorth(1), owner_phone: '9811100005' });
    await venueLead('Clay Barn (call)', { map_link: maps(1), contacts: [{ name: 'A', mobile_number: '9811100005' }] });
    const anchor = await seedEntity('HOST');
    expect(await connectKnown('VENUE', anchor, config(), 'job-1')).toEqual({ from_partners: 1, from_crm: 0 });
    expect(await connected(anchor)).toEqual([['Clay Barn', 1]]);
  });

  it('keeps to what was asked for: no CRM leads, no partners, or one category only', async () => {
    const pottery = await seedCategory('Pottery');
    await seedVenue({ ...kmNorth(1) });
    await seedVenue({
      venue_name: 'Pottery Barn',
      ...kmNorth(2),
      venue_categories: [{ super_category_id: newId(), super_category_name: 'Arts', category_id: pottery, category_name: 'Pottery' }],
    });
    await venueLead('Pinned Cafe', { map_link: maps(3) });
    const run = async (over: Record<string, unknown>) => connectKnown('VENUE', await seedEntity('HOST'), config(over), 'job-1');
    expect(await run({ include_crm: false })).toEqual({ from_partners: 2, from_crm: 0 });
    expect(await run({ include_onboarded: false })).toEqual({ from_partners: 0, from_crm: 1 });
    expect(await run({ category_ids: [pottery] })).toEqual({ from_partners: 1, from_crm: 0 });
  });

  it('an anchor with no place has nothing around it', async () => {
    await seedVenue();
    const anchor = await seedEntity('HOST', { geo: undefined, place: null });
    expect(await connectKnown('VENUE', anchor, config(), 'job-1')).toEqual({});
    expect(await knownAround('VENUE', anchor, config())).toEqual([]);
    expect(await StrategicRelationModel.countDocuments({})).toBe(0);
  });
});

describe('venue leads the CRM could only place by city', () => {
  const ADDRESS = '12 Vibhuti Khand';

  beforeEach(async () => {
    await seedCity();
    env.mockImplementation((key: string) => Promise.resolve(key === 'GOOGLE_MAP_API' ? 'maps-key' : ''));
  });

  it('get their pin when Google knows the typed address exactly', async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(jsonResponse(geocodeAnswer(kmNorth(2)))));
    const lead = await venueLead('Typed Cafe', { city: 'LUCKNOW', full_address: ADDRESS });
    const anchor = await seedEntity('HOST');
    expect(await connectKnown('VENUE', anchor, config(), 'job-1')).toMatchObject({ from_crm: 1 });
    expect(await connected(anchor)).toEqual([['Typed Cafe', 2]]);
    expect(await VenueLeadModel.findById(lead._id).lean()).toMatchObject({ map_link: maps(2), geo_precision: 'PIN' });
  });

  it('stay where they were when Google does not, or when no address was typed', async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(jsonResponse(geocodeAnswer(kmNorth(2), { types: ['sublocality'] }))));
    const typed = await venueLead('Typed Cafe', { full_address: ADDRESS });
    const blank = await venueLead('Blank Cafe');
    await VenueLeadModel.collection.updateOne({ _id: blank._id }, { $unset: { full_address: 1 } });
    expect(await connectKnown('VENUE', await seedEntity('HOST'), config(), 'job-1')).toMatchObject({ from_crm: 0 });
    for (const { _id } of [typed, blank]) {
      const stored = await VenueLeadModel.findById(_id).lean();
      expect([stored?.map_link ?? '', stored?.geo_precision]).toEqual(['', 'CITY']);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('are not looked up for an anchor whose city is unknown', async () => {
    await venueLead('Typed Cafe', { full_address: ADDRESS });
    await connectKnown('VENUE', await seedEntity('HOST', { city: '' }), config(), 'job-1');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('knownAround', () => {
  it('gives the partners in reach with the numbers they answer on', async () => {
    await seedVenue({ ...kmNorth(1), owner_phone: '9811100005' });
    await syncPartners('VENUE');
    const [known, ...rest] = await knownAround('VENUE', await seedEntity('HOST'), config());
    expect(rest).toEqual([]);
    expect([...known.keys]).toContain('phone:9811100005');
  });
});

describe('category filter', () => {
  it('matches by id, or by name when the entity carries no category of its own', async () => {
    const id = await seedCategory('Pottery');
    const filter = await categoryFilter(config({ category_ids: [id] }));
    expect(inCategory(entityDoc('VENUE', { category_ids: [id] }), filter)).toBe(true);
    expect(inCategory(entityDoc('VENUE', { super_category_id: id }), filter)).toBe(true);
    expect(inCategory(entityDoc('VENUE', { topics: ['pottery'] }), filter)).toBe(true);
    expect(inCategory(entityDoc('VENUE', { category_ids: [newId()], topics: ['dance'] }), filter)).toBe(false);
    expect(await categoryFilter(config())).toBeNull();
    expect(inCategory(entityDoc('VENUE'), null)).toBe(true);
  });
});
