jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => {
  const actual = jest.requireActual('@modules/crm/marketing/igLeads/igLead.serper');
  return { ...actual, serperReady: jest.fn(), searchPlaces: jest.fn(), searchProfiles: jest.fn(), searchWeb: jest.fn() };
});
jest.mock('@modules/crm/marketing/igLeads/igLead.discovery', () => ({ discoveryReader: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.llm', () => ({ ...jest.requireActual('@modules/crm/marketing/social/social.llm'), askForJson: jest.fn() }));
jest.mock('@utils/open-graph', () => ({ ...jest.requireActual('@utils/open-graph'), fetchOpenGraph: jest.fn() }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn().mockResolvedValue('') }));

import { VenueLeadModel } from '@modules/crm/crm/crm.model';
import { LeadCandidateModel } from '@modules/crm/leadResearch/leadResearch.model';
import { discoveryReader } from '@modules/crm/marketing/igLeads/igLead.discovery';
import { searchPlaces, searchProfiles, serperReady, type PlaceHit } from '@modules/crm/marketing/igLeads/igLead.serper';
import { askForJson } from '@modules/crm/marketing/social/social.llm';
import { fetchOpenGraph } from '@utils/open-graph';
import { distanceFrom, runSearch, type SearchContext, type SearchTask } from '../../strategic.discover';
import { syncPartnerRows } from '../../strategic.entities';
import { knownPartners } from '../../strategic.identity';
import { StrategicEntityModel, StrategicRelationModel } from '../../strategic.model';
import { ACTOR, AREA, CENTRE, CITY, config, entityDoc, geoOf, instagramProfile, kmNorth, listing, seedCity, seedEntity, seedVenue } from '../fixtures.lower';

/** One public search around an anchor: what is inside the radius is queued, scored and connected, the rest is counted. */

const places = searchPlaces as jest.Mock;
const profiles = searchProfiles as jest.Mock;
const reader = discoveryReader as jest.Mock;
const ask = askForJson as jest.Mock;
let fetchSpy: jest.SpyInstance;

let query = 0;
/** Search answers are kept for a day, so each search here has words of its own. */
const task = (over: Partial<SearchTask> = {}): SearchTask => {
  query += 1;
  return { target: 'VENUE', source: 'GOOGLE_MAPS', query: `pottery studio ${query}`, ...over };
};
const context = async (over: Partial<SearchContext> = {}): Promise<SearchContext> => ({
  anchor: over.anchor ?? (await seedEntity('HOST', { name: 'Ravi Verma' })),
  config: config(),
  jobId: 'job-1',
  actor: ACTOR,
  known: [],
  category: 'Pottery',
  ...over,
});
let phone = 9_810_000_000;
/** A listing with a phone of its own. */
const venue = (title: string, km: number, over: Partial<PlaceHit> = {}) => {
  phone += 1;
  return listing(title, kmNorth(km), { phone: String(phone), ...over });
};
const named = (name: string) => StrategicEntityModel.findOne({ name }).lean();
const readBios = (bios: Record<string, string>) =>
  reader.mockResolvedValue({ read: jest.fn((username: string) => Promise.resolve(instagramProfile(username, { name: username, bio: bios[username] }))) });

beforeEach(() => {
  (serperReady as jest.Mock).mockResolvedValue(true);
  (fetchOpenGraph as jest.Mock).mockResolvedValue(null);
  reader.mockResolvedValue(null);
  ask.mockResolvedValue({ leads: [] });
  fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('unexpected network call')));
});
afterEach(() => fetchSpy.mockRestore());

describe('around a host', () => {
  it('a host anchor with a 5 km search connects the venues inside it and counts the rest', async () => {
    places.mockResolvedValue([venue('Near Studio', 1), venue('Edge Studio', 4.99), venue('Far Studio', 5.2)]);
    const run = await context();
    expect(run.config.radius_km).toBe(5);
    const outcome = await runSearch(task(), run);
    expect(outcome.stats).toMatchObject({ searches: 1, discovered: 3, outside_radius: 1, unconfirmed_location: 0 });
    expect(outcome.candidates).toHaveLength(2);
    const rows = await StrategicRelationModel.find({}).sort({ distance_km: 1 }).lean();
    expect(rows.map((row) => [row.distance_km, row.approximate, row.job_ids])).toEqual([
      [1, false, ['job-1']],
      [4.99, false, ['job-1']],
    ]);
    expect(await named('Near Studio')).toMatchObject({
      entity_type: 'VENUE',
      city: CITY,
      place: { source: 'GOOGLE_MAPS' },
      onboarding_status: 'NOT_ONBOARDED',
    });
    expect(await LeadCandidateModel.countDocuments({ name: 'Far Studio' })).toBe(0);
  });

  it('discovers nearby venues, hosts and communities, each queued as its own kind of lead', async () => {
    await seedCity();
    const run = await context();
    const here = `Pottery in ${AREA}, ${CITY}`;
    readBios({ clayhost: here, clayclub: here });
    places.mockResolvedValue([venue('Near Studio', 1)]);
    await runSearch(task(), run);
    profiles.mockResolvedValueOnce([{ username: 'clayhost', snippet: 'Clay host' }]).mockResolvedValueOnce([{ username: 'clayclub', snippet: 'Clay club' }]);
    await runSearch(task({ target: 'HOST', source: 'INSTAGRAM' }), run);
    await runSearch(task({ target: 'COMMUNITY', source: 'INSTAGRAM' }), run);
    const queued = await LeadCandidateModel.find({}).sort({ _id: 1 }).lean();
    expect(queued.map((row) => [row.name, row.lead_type, row.origin, row.job_id])).toEqual([
      ['Near Studio', 'VENUE_LEAD', 'DISCOVERY', 'job-1'],
      ['clayhost', 'HOST_LEAD', 'DISCOVERY', 'job-1'],
      ['clayclub', 'COMMUNITY_LEAD', 'DISCOVERY', 'job-1'],
    ]);
    const found = await Promise.all(queued.map((row) => named(row.name)));
    expect(found.map((row) => row?.entity_type)).toEqual(['VENUE', 'HOST', 'COMMUNITY']);
    expect(await StrategicRelationModel.countDocuments({ job_ids: 'job-1' })).toBe(3);
  });
});

describe('where an Instagram profile is', () => {
  const instagram = () => task({ target: 'HOST', source: 'INSTAGRAM' });

  it('is only what the profile itself says: its area is approximate, its city alone is not confirmed', async () => {
    await seedCity();
    const bios = { inarea: `Clay in ${AREA}, ${CITY}`, incity: `Clay in ${CITY}`, nowhere: 'Clay' };
    readBios(bios);
    profiles.mockResolvedValue(Object.keys(bios).map((username) => ({ username, snippet: '' })));
    const outcome = await runSearch(instagram(), await context());
    expect(outcome.stats).toMatchObject({ discovered: 3, outside_radius: 0, unconfirmed_location: 2 });
    expect(await named('inarea')).toMatchObject({ city: CITY, area: AREA, place: { precision: 'AREA', source: 'LOCALITY', centre_kind: 'APPROXIMATE' } });
    expect(await named('incity')).toMatchObject({ city: CITY, area: '', place: null });
    expect(await named('nowhere')).toMatchObject({ city: '', area: '', place: null });
    const distances = await StrategicRelationModel.find({}).sort({ distance_km: 1 }).lean();
    expect(distances.map((row) => [row.distance_km, row.approximate])).toEqual([
      [null, true],
      [null, true],
      [1.11, true],
    ]);
  });

  it('an area nobody can place gives no point, never the city centre', async () => {
    await seedCity({ location_zones: [] });
    profiles.mockResolvedValue([{ username: 'inarea', snippet: `Clay (@inarea) ${AREA} ${CITY}` }]);
    const outcome = await runSearch(instagram(), await context());
    expect(outcome.stats.unconfirmed_location).toBe(1);
    expect(await named('Clay')).toMatchObject({ place: null });
  });
});

describe('who was already known', () => {
  it('an onboarded partner found again is connected, not offered to the CRM as new', async () => {
    const [partner] = await syncPartnerRows('VENUE', [await seedVenue({ ...kmNorth(2), owner_phone: '9811100005' })]);
    places.mockResolvedValue([venue('Clay Barn Studio', 2, { phone: '9811100005' })]);
    const outcome = await runSearch(task(), await context({ known: await knownPartners([partner]) }));
    expect(outcome).toMatchObject({ stats: { duplicates: 1 }, candidates: [] });
    expect(await StrategicRelationModel.findOne({}).lean()).toMatchObject({ distance_km: 2 });
  });

  it('a CRM lead with the same phone is the same business', async () => {
    const lead = await VenueLeadModel.create({
      venue_name: 'Barn Cafe',
      city: CITY,
      full_address: 'x',
      contacts: [{ name: 'A', mobile_number: '9811100006' }],
    });
    places.mockResolvedValue([venue('Barn Cafe', 1, { phone: '9811100006' })]);
    expect(await runSearch(task(), await context())).toMatchObject({ stats: { duplicates: 1 }, candidates: [] });
    expect(await named('Barn Cafe')).toMatchObject({ lead_id: String(lead._id) });
  });

  it('a place found again by the next search is counted as a repeat, not as another find', async () => {
    places.mockResolvedValue([venue('Near Studio', 1)]);
    const run = await context();
    expect((await runSearch(task(), run)).stats.duplicates).toBeUndefined();
    expect((await runSearch(task({ query: 'clay studio again' }), run)).stats).toMatchObject({ discovered: 1, duplicates: 1 });
    expect(await LeadCandidateModel.countDocuments({})).toBe(1);
    expect(await StrategicRelationModel.countDocuments({})).toBe(1);
  });

  it('the anchor finding itself is left out', async () => {
    const [anchor] = await syncPartnerRows('VENUE', [await seedVenue({ owner_phone: '9811100005' })]);
    places.mockResolvedValue([venue('Clay Barn', 0, { phone: '9811100005' })]);
    const outcome = await runSearch(task(), await context({ anchor, known: await knownPartners([anchor]) }));
    expect(outcome.stats).toEqual({ searches: 1, discovered: 1, outside_radius: 0, unconfirmed_location: 0 });
    expect(await StrategicRelationModel.countDocuments({})).toBe(0);
  });

  it('a candidate found by an earlier search is not queued twice, and counts as verified once it qualified', async () => {
    places.mockResolvedValue([venue('Near Studio', 1)]);
    const run = await context();
    await runSearch(task(), run);
    await LeadCandidateModel.updateMany({}, { $set: { qualification: 'QUALIFIED', 'result.qualification': 'QUALIFIED' } });
    const again = await runSearch(task(), run);
    expect(again.stats.verified).toBe(1);
    expect(again.candidates).toHaveLength(1);
    expect(await LeadCandidateModel.countDocuments({})).toBe(1);
  });

  it('a candidate queued by somebody else, with no entity yet, is used as it is', async () => {
    const queued = await LeadCandidateModel.create({
      lead_type: 'VENUE_LEAD',
      origin: 'MCP',
      name: 'Typed Name',
      phones: ['9811100007'],
      keys: ['phone:9811100007'],
    });
    places.mockResolvedValue([venue('Near Studio', 1, { phone: '9811100007' })]);
    await runSearch(task(), await context());
    expect(await named('Typed Name')).toMatchObject({ candidate_id: String(queued._id), geo: geoOf(kmNorth(1)) });
  });
});

describe('branches of one brand', () => {
  const website = 'https://claybarn.in/';

  it.each([
    ['website', website],
    ['Instagram', 'https://www.instagram.com/claybarn/'],
  ])('two branches sharing their %s at different places are not merged, and the second waits for a person', async (_what, link) => {
    places.mockResolvedValue([venue('Clay Barn Gomti', 1, { website: link }), venue('Clay Barn Indira', 3, { website: link })]);
    const run = await context();
    const outcome = await runSearch(task(), run);
    expect(outcome.stats.pending).toBe(1);
    expect(outcome.candidates).toHaveLength(1);
    expect(await named('Clay Barn Gomti')).toMatchObject({ identity_pending: false, geo: geoOf(kmNorth(1)) });
    expect(await named('Clay Barn Indira')).toMatchObject({ identity_pending: true, geo: geoOf(kmNorth(3)) });
    // Finding both again changes nothing.
    const again = await runSearch(task(), run);
    expect(again.stats.pending).toBe(1);
    expect(await LeadCandidateModel.countDocuments({})).toBe(2);
    expect(await StrategicEntityModel.countDocuments({ entity_type: 'VENUE' })).toBe(2);
  });

  it('a branch with no phone or email of its own cannot be told apart, and the research says so', async () => {
    places.mockResolvedValue([venue('Clay Barn Gomti', 1, { website, phone: '' }), venue('Clay Barn Indira', 3, { website, phone: '' })]);
    const outcome = await runSearch(task(), await context());
    expect(outcome.notes).toEqual([expect.stringMatching(/^Clay Barn Indira: another branch of a known business/)]);
    expect(await StrategicEntityModel.countDocuments({ entity_type: 'VENUE' })).toBe(1);
  });

  it('one phone at two addresses is one business, which stays where it was first found', async () => {
    places.mockResolvedValue([venue('Clay Barn Gomti', 1, { phone: '9811100009' }), venue('Clay Barn Indira', 3, { phone: '9811100009' })]);
    const outcome = await runSearch(task(), await context());
    expect(outcome.notes).toEqual([]);
    expect(await LeadCandidateModel.countDocuments({})).toBe(1);
    expect(await named('Clay Barn Gomti')).toMatchObject({ geo: geoOf(kmNorth(1)), identity_pending: false });
    expect(await StrategicRelationModel.find({}).lean()).toEqual([expect.objectContaining({ distance_km: 1 })]);
  });

  it('a second branch of an onboarded partner, or of a CRM lead, is not taken for the one already known', async () => {
    const [partner] = await syncPartnerRows('VENUE', [await seedVenue({ ...kmNorth(1), owner_phone: '9811100005' })]);
    const known = await knownPartners([partner]);
    places.mockResolvedValue([venue('Clay Barn Gomti', 1, { website, phone: '9811100005' }), venue('Clay Barn Indira', 3, { website })]);
    const run = await context({ known });
    expect((await runSearch(task(), run)).stats).toMatchObject({ duplicates: 1, pending: 1 });
    expect(await named('Clay Barn Indira')).toMatchObject({ identity_pending: true, partner_id: null, geo: geoOf(kmNorth(3)) });

    const pin = { geo: geoOf(kmNorth(1)), geo_precision: 'PIN' };
    const lead = await VenueLeadModel.create({ venue_name: 'Loft', city: CITY, full_address: 'x', website: 'https://loft.in/', ...pin });
    places.mockResolvedValue([venue('Loft One', 1, { website: 'https://loft.in/' }), venue('Loft Two', 4, { website: 'https://loft.in/' })]);
    expect((await runSearch(task(), run)).stats).toMatchObject({ duplicates: 1, pending: 1 });
    expect(await named('Loft')).toMatchObject({ lead_id: String(lead._id) });
    expect(await named('Loft Two')).toMatchObject({ identity_pending: true, lead_id: null });
  });

  it('a candidate deleted while the search runs is noted, not invented', async () => {
    await LeadCandidateModel.create({ lead_type: 'VENUE_LEAD', origin: 'MCP', name: 'Gone', keys: ['phone:9811100007'] });
    places.mockResolvedValue([venue('Near Studio', 1, { phone: '9811100007' })]);
    const spy = jest.spyOn(LeadCandidateModel, 'findById').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    const outcome = await runSearch(task(), await context());
    spy.mockRestore();
    expect(outcome.notes).toHaveLength(1);
    expect(outcome.candidates).toEqual([]);
  });
});

describe('what could not be done is said', () => {
  it('a provider failure is reported and not hidden', async () => {
    places.mockRejectedValue(new Error('Serper quota exhausted'));
    await expect(runSearch(task(), await context())).rejects.toThrow('Serper quota exhausted');
    expect(await StrategicRelationModel.countDocuments({})).toBe(0);
  });

  it('an AI that does not answer is noted, and what was found is still kept', async () => {
    places.mockResolvedValue([venue('Near Studio', 1)]);
    ask.mockRejectedValue(new Error('AI off'));
    const outcome = await runSearch(task(), await context());
    expect(outcome.notes).toEqual([expect.stringContaining('AI off')]);
    expect(outcome.candidates).toHaveLength(1);
  });

  it('a listing with nothing to verify it by is refused with the reason', async () => {
    places.mockResolvedValue([listing('No Contact', kmNorth(1))]);
    const outcome = await runSearch(task(), await context());
    expect(outcome.notes).toEqual([expect.stringMatching(/^No Contact: .*at least one way to verify/)]);
    expect(outcome.stats).toMatchObject({ discovered: 1 });
  });

  it('a search that finds nothing only counts itself', async () => {
    places.mockResolvedValue([]);
    const outcome = await runSearch(task(), await context());
    expect(outcome).toEqual({ stats: { searches: 1, discovered: 0, outside_radius: 0, unconfirmed_location: 0 }, notes: [], candidates: [] });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('what the anchor lacks', () => {
  it('without a place of its own nothing is measured, and nothing is thrown away', async () => {
    places.mockResolvedValue([venue('Far Studio', 30)]);
    const anchor = await seedEntity('HOST', { geo: undefined, place: null });
    expect((await runSearch(task(), await context({ anchor }))).stats.outside_radius).toBe(0);
    expect(await StrategicRelationModel.findOne({}).lean()).toMatchObject({ distance_km: null, approximate: true });
  });

  it('an unknown city contradicts nothing, and a listing in another city does not inherit the anchor city', async () => {
    places.mockResolvedValueOnce([venue('Near Studio', 1)]).mockResolvedValueOnce([venue('Pune Studio', 1, { address: '1 MG Road, Pune' })]);
    await runSearch(task(), await context({ anchor: await seedEntity('HOST', { city: '' }) }));
    expect(await named('Near Studio')).toMatchObject({ city: '', geo: geoOf(kmNorth(1)) });
    await runSearch(task(), await context());
    expect(await named('Pune Studio')).toMatchObject({ city: '' });
  });

  it('distance is the same from either side, and unknown when either place is', () => {
    const [host, studio] = [entityDoc('HOST'), entityDoc('VENUE', { geo: geoOf(kmNorth(2.5)) })];
    expect(distanceFrom(host, studio)).toBe(2.5);
    expect(distanceFrom(studio, host)).toBe(2.5);
    expect(distanceFrom(host, entityDoc('VENUE', { geo: undefined }))).toBeNull();
    expect(distanceFrom(entityDoc('HOST', { geo: undefined }), studio)).toBeNull();
    expect(distanceFrom(host, entityDoc('VENUE', { geo: geoOf(CENTRE) }))).toBe(0);
  });
});
