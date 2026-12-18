jest.mock('@modules/crm/marketing/igLeads/igLead.serper', () => {
  const actual = jest.requireActual('@modules/crm/marketing/igLeads/igLead.serper');
  return { ...actual, searchPlaces: jest.fn(), searchProfiles: jest.fn(), searchWeb: jest.fn() };
});
jest.mock('@modules/crm/marketing/igLeads/igLead.discovery', () => ({ discoveryReader: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.llm', () => ({ ...jest.requireActual('@modules/crm/marketing/social/social.llm'), askForJson: jest.fn() }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { discoveryReader } from '@modules/crm/marketing/igLeads/igLead.discovery';
import { searchPlaces, searchWeb } from '@modules/crm/marketing/igLeads/igLead.serper';
import { askForJson } from '@modules/crm/marketing/social/social.llm';
import { LeadCandidateModel } from '@modules/crm/leadResearch/leadResearch.model';
import type { GeoPoint } from '@modules/platform/location/location.geo';
import { StrategicEntityModel, StrategicEvidenceModel, type StrategicEntityDoc } from '../../strategic.model';
import { exactAddress, listingPoint, resolveLocation } from '../../strategic.location';
import {
  AREA,
  AREA_CENTRE,
  CENTRE,
  CITY,
  CITY_CENTRE,
  entityRow,
  geocodeAnswer,
  geoOf,
  HOME_ADDRESS,
  instagramProfile,
  jsonResponse,
  kmNorth,
  listing,
  placeOf,
  seedCity,
  seedEntity,
  seedHost,
  seedPod,
  seedVenue,
} from '../fixtures.lower';

/** Where a research is centred: every source in order, the first exact point wins, and nothing is ever invented. */

const places = searchPlaces as jest.Mock;
const web = searchWeb as jest.Mock;
const ask = askForJson as jest.Mock;
const env = getRuntimeEnvValue as jest.Mock;
const reader = discoveryReader as jest.Mock;
let fetchSpy: jest.SpyInstance;

const addressAsked = (url: unknown) => new URL(String(url)).searchParams.get('address') ?? '';
/** Google knows these addresses and no other. */
const googleKnows = (known: Record<string, { point: GeoPoint; over?: Record<string, unknown> }>) =>
  fetchSpy.mockImplementation((url: unknown) => {
    const hit = known[addressAsked(url)];
    return Promise.resolve(jsonResponse(hit ? geocodeAnswer(hit.point, hit.over) : { status: 'ZERO_RESULTS', results: [] }));
  });
const asked = () => fetchSpy.mock.calls.map(([url]) => addressAsked(url));
const resolve = (entity: StrategicEntityDoc, refresh = false) => resolveLocation(entity, { detail: 'strategic job-1', refresh });

/** Somebody known only from the public web. */
async function fromTheWeb(over: Record<string, unknown> = {}, entity: Partial<StrategicEntityDoc> = {}) {
  const candidate = await LeadCandidateModel.create({ lead_type: 'HOST_LEAD', origin: 'DISCOVERY', name: 'Clay Work', city: CITY, ...over });
  return seedEntity('HOST', { candidate_id: String(candidate._id), name: 'Clay Work', geo: undefined, place: null, ...entity });
}

beforeEach(() => {
  env.mockResolvedValue('maps-key');
  places.mockResolvedValue([]);
  web.mockResolvedValue([]);
  ask.mockResolvedValue({ events: [], facts: [] });
  reader.mockResolvedValue(null);
  fetchSpy = jest.spyOn(globalThis, 'fetch');
  googleKnows({});
});
afterEach(() => fetchSpy.mockRestore());

describe('what Duncit already holds comes first', () => {
  const place = { geo: undefined, place: null, candidate_id: null };

  it("a venue's own coordinates are used without asking anybody", async () => {
    const entity = await seedEntity('VENUE', { ...place, partner_id: await seedVenue() });
    const answer = await resolve(entity);
    expect(answer).toMatchObject({
      located: { point: CENTRE, place: { source: 'BUSINESS_COORDINATES', centre_kind: 'PERMANENT', precision: 'EXACT' } },
      notes: [],
    });
    expect(answer.entity).toMatchObject({ geo: geoOf(CENTRE), located_at: expect.any(Date) });
    expect([fetchSpy, places, web, ask].every((source) => source.mock.calls.length === 0)).toBe(true);
  });

  it('a venue without coordinates is placed by its address, read back with its parts', async () => {
    googleKnows({ '12 Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh, 226010': { point: kmNorth(1) } });
    const entity = await seedEntity('VENUE', { ...place, partner_id: await seedVenue({ lat: null, lng: null }) });
    expect((await resolve(entity)).located).toMatchObject({
      point: kmNorth(1),
      place: {
        source: 'PARTNER_ADDRESS',
        centre_kind: 'PERMANENT',
        label: 'Clay Barn',
        state: 'Uttar Pradesh',
        district: 'Lucknow Division',
        postal_code: '226010',
      },
    });
  });

  it("a lead's own map pin comes before its typed address", async () => {
    const lead = await VenueLeadModel.create({
      venue_name: 'Barn Cafe',
      city: CITY,
      full_address: '12 Vibhuti Khand',
      geo: geoOf(kmNorth(2)),
      geo_precision: 'PIN',
    });
    const answer = await resolve(await seedEntity('VENUE', { ...place, lead_id: String(lead._id) }));
    expect(answer.located).toMatchObject({ point: kmNorth(2), place: { source: 'CRM_ADDRESS', centre_kind: 'VERIFIED_VENUE' } });
    expect(asked()).toEqual([]);
  });

  it("a lead's typed address is asked for in its city, and its area alone is not taken as its address", async () => {
    googleKnows({ '12 Vibhuti Khand, Lucknow': { point: kmNorth(1) } });
    const lead = await VenueLeadModel.create({
      venue_name: 'Barn Cafe',
      city: CITY,
      area: AREA,
      full_address: '12 Vibhuti Khand',
      geo: geoOf(AREA_CENTRE),
      geo_precision: 'AREA',
    });
    const answer = await resolve(await seedEntity('VENUE', { ...place, name: 'Barn Cafe', lead_id: String(lead._id) }));
    expect(answer.located).toMatchObject({ point: kmNorth(1), place: { source: 'CRM_ADDRESS', label: 'Barn Cafe' } });
  });
});

describe('then the public web', () => {
  it('its own Google listing, found by the phone it publishes', async () => {
    places.mockResolvedValue([listing('Somebody else', kmNorth(8)), listing('Clay Work Studio', kmNorth(1), { phone: '098765 43210' })]);
    const answer = await resolve(await fromTheWeb({ phones: ['9876543210'] }));
    expect(places).toHaveBeenCalledWith(`Clay Work ${AREA} ${CITY}`);
    expect(answer.located).toMatchObject({ point: kmNorth(1), place: { source: 'GOOGLE_MAPS', centre_kind: 'PERMANENT', label: 'Clay Work Studio' } });
  });

  const PAGE = 'Clay Work studio, 12 Vibhuti Khand, Gomti Nagar, Lucknow. Open daily.';
  const ADDRESS = '12 Vibhuti Khand, Gomti Nagar, Lucknow';
  const addressFact = (source: string, quote = ADDRESS) => ({ field: 'address', source, quote });

  it('an address printed on its own website, with the page filed as evidence', async () => {
    web.mockResolvedValue([
      { link: 'https://claywork.in/contact', title: 'Clay Work', snippet: PAGE },
      { link: 'https://directory.in/clay-work', title: 'Clay Work', snippet: 'Clay Work, 9 Hazratganj, Lucknow' },
    ]);
    ask.mockResolvedValue({ facts: [addressFact('S1')] });
    googleKnows({ [ADDRESS]: { point: kmNorth(1) } });
    const entity = await fromTheWeb({ website: 'https://www.claywork.in/home' });
    expect((await resolve(entity)).located).toMatchObject({ point: kmNorth(1), place: { source: 'WEBSITE', centre_kind: 'PERMANENT' } });
    expect(web).toHaveBeenCalledWith('site:claywork.in Clay Work address contact');
    // Another site's page about it is not its own page, so the AI never sees it.
    expect(JSON.stringify(ask.mock.calls)).not.toContain('Hazratganj');
    expect(await StrategicEvidenceModel.findOne({ entity_id: String(entity._id) }).lean()).toMatchObject({
      field: 'address',
      quote: ADDRESS,
      source_url: 'https://claywork.in/contact',
    });
  });

  it('the website is asked before the Instagram bio, which answers when the website does not', async () => {
    web.mockResolvedValue([{ link: 'https://claywork.in/', title: 'Clay Work', snippet: 'Clay Work, Unit 4, Somewhere Lane' }]);
    reader.mockResolvedValue({ read: jest.fn().mockResolvedValue(instagramProfile('claywork', { bio: PAGE })) });
    ask.mockResolvedValue({ facts: [addressFact('S2'), addressFact('S1', 'Unit 4, Somewhere Lane')] });
    googleKnows({ [ADDRESS]: { point: kmNorth(1) } });
    const answer = await resolve(await fromTheWeb({ website: 'https://claywork.in/', instagram_handle: 'claywork' }));
    expect(asked()).toEqual([`Unit 4, Somewhere Lane, ${CITY}`, ADDRESS]);
    expect(answer.located).toMatchObject({ place: { source: 'INSTAGRAM' } });
  });

  it('an Instagram handle nobody can read is passed over', async () => {
    const answer = await resolve(await fromTheWeb({ instagram_handle: 'claywork' }));
    expect(answer).toMatchObject({ located: null, notes: [] });
    reader.mockResolvedValue({ read: jest.fn().mockResolvedValue(null) });
    expect((await resolve(await fromTheWeb({ instagram_handle: 'claywork2' }))).located).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('last, where its workshops were held, and its locality', () => {
  it('a host without a permanent place gets its past workshop venue as centre, and the centre kind says so', async () => {
    const { id, user_id } = await seedHost();
    await seedPod({ pod_hosts_id: [user_id], venue_id: await seedVenue({ ...kmNorth(2) }) });
    const answer = await resolve(await seedEntity('HOST', { partner_id: id, candidate_id: null, name: 'Ravi Verma', geo: undefined, place: null }));
    expect(answer.located).toMatchObject({ point: kmNorth(2), place: { source: 'EVENT_VENUE', centre_kind: 'HISTORICAL_EVENT', label: 'Clay Barn' } });
    expect(answer.entity.geo).toEqual(geoOf(kmNorth(2)));
  });

  it('a private home address is never read or used', async () => {
    await seedCity();
    const { id } = await seedHost();
    googleKnows({ [HOME_ADDRESS]: { point: kmNorth(7) } });
    const answer = await resolve(await seedEntity('HOST', { partner_id: id, candidate_id: null, name: 'Ravi Verma', area: '', geo: undefined, place: null }));
    expect(answer.located).toBeNull();
    const sentOut = JSON.stringify([fetchSpy, places, web, ask].map((source) => source.mock.calls));
    expect(decodeURIComponent(sentOut)).not.toMatch(/Private Lane|Aliganj|226024/);
    expect(JSON.stringify(answer.entity)).not.toMatch(/Private Lane|Aliganj|226024/);
  });

  it("its locality's centre is used as a labelled, approximate fallback", async () => {
    await seedCity();
    expect((await resolve(await fromTheWeb())).located).toMatchObject({
      point: AREA_CENTRE,
      place: { precision: 'AREA', source: 'LOCALITY', centre_kind: 'APPROXIMATE', label: AREA, address: `${AREA}, ${CITY}` },
    });
  });

  it('a city centre is never used as an exact location, and nothing is invented when no source has a place', async () => {
    await seedCity({ location_zones: [] });
    const wide = { types: ['locality', 'political'] };
    googleKnows({ Lucknow: { point: CITY_CENTRE, over: wide } });
    const lead = await HostLeadModel.create({ host_name: 'Ravi', city: CITY, geo: geoOf(CITY_CENTRE), geo_precision: 'CITY' });
    const entity = await seedEntity('HOST', { lead_id: String(lead._id), candidate_id: null, name: 'Ravi', geo: undefined, place: null });
    const answer = await resolve(entity);
    expect(answer).toMatchObject({ located: null, notes: [] });
    const stored = await entityRow(entity._id);
    expect(stored).toMatchObject({ place: null, located_at: expect.any(Date) });
    expect(stored.geo).toBeUndefined();
    expect(await exactAddress('Lucknow', CITY, 'WEBSITE', 'x')).toBeNull();
  });
});

describe('exactAddress', () => {
  const SPOT = '12 Vibhuti Khand, Lucknow';

  it('takes a building Google knows in the right city and nothing less', async () => {
    googleKnows({
      [SPOT]: { point: CENTRE },
      'Vibhuti Khand, Lucknow': { point: CENTRE, over: { types: ['sublocality'] } },
      'Unit 1, Lucknow': { point: CENTRE, over: { partial_match: true } },
    });
    expect(await exactAddress('12 Vibhuti Khand', CITY, 'WEBSITE', 'Clay')).toMatchObject({ point: CENTRE, place: { source: 'WEBSITE', label: 'Clay' } });
    expect(await exactAddress('Vibhuti Khand', CITY, 'WEBSITE', '')).toBeNull();
    expect(await exactAddress('Unit 1', CITY, 'WEBSITE', '')).toBeNull();
  });

  it('a building found in another city is not it; with no city there is nothing to contradict', async () => {
    const pune = { formatted_address: '12 MG Road, Pune', address_components: [{ long_name: 'Pune', types: ['locality'] }] };
    googleKnows({ '12 MG Road, Lucknow': { point: kmNorth(900), over: pune }, '12 MG Road': { point: kmNorth(900), over: pune } });
    expect(await exactAddress('12 MG Road', CITY, 'WEBSITE', '')).toBeNull();
    expect(await exactAddress('12 MG Road', '', 'WEBSITE', '')).toMatchObject({ point: kmNorth(900) });
  });

  it('asks nothing when there is no address', async () => {
    expect(await exactAddress('', CITY, 'PARTNER_ADDRESS', '')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('listingPoint', () => {
  it('a listing without a pin is placed by its address', async () => {
    googleKnows({ '12 Vibhuti Khand, Gomti Nagar, Lucknow': { point: kmNorth(1) } });
    expect(await listingPoint(listing('Clay Barn', null), CITY)).toMatchObject({ point: kmNorth(1), place: { source: 'GOOGLE_MAPS', label: 'Clay Barn' } });
    expect(await listingPoint(listing('Clay Barn', null, { lat: 1 }), CITY)).toMatchObject({ point: kmNorth(1) });
    expect(await listingPoint(listing('Clay Barn', null, { address: '' }), CITY)).toBeNull();
  });
});

describe('when a source fails', () => {
  it('a provider failure is reported and not hidden, and the next source is still asked', async () => {
    await seedCity();
    places.mockRejectedValue(new Error(`Serper quota exhausted ${'x'.repeat(400)}`));
    web.mockResolvedValue([{ link: 'https://claywork.in/', title: 'Clay Work', snippet: 'Clay Work, Lucknow' }]);
    ask.mockRejectedValue(new Error('AI off'));
    const answer = await resolve(await fromTheWeb({ website: 'https://claywork.in/' }));
    expect(answer.located).toMatchObject({ place: { source: 'LOCALITY' } });
    expect(answer.notes).toHaveLength(2);
    expect(answer.notes[0]).toMatch(/^Serper quota exhausted/);
    expect(answer.notes[0]).toHaveLength(300);
    expect(answer.notes[1]).toContain('AI off');
  });

  it('a building already known is not traded for its locality, nor lost', async () => {
    await seedCity();
    places.mockRejectedValue(new Error('Serper quota exhausted'));
    const entity = await fromTheWeb({}, { geo: geoOf(kmNorth(3)), place: placeOf() });
    expect((await resolve(entity)).located).toMatchObject({ point: kmNorth(3), place: { precision: 'EXACT' } });
    expect((await entityRow(entity._id)).geo).toEqual(geoOf(kmNorth(3)));
  });

  it('a locality known from before stays when nothing answers today', async () => {
    const entity = await fromTheWeb({}, { geo: geoOf(AREA_CENTRE), place: placeOf({ precision: 'AREA', source: 'LOCALITY' }) });
    expect((await resolve(entity)).located).toMatchObject({ point: AREA_CENTRE, place: { precision: 'AREA' } });
  });
});

describe('a recent answer', () => {
  const day = 24 * 60 * 60 * 1000;

  it('is reused for thirty days unless a refresh is asked for', async () => {
    places.mockResolvedValue([listing('Clay Work', kmNorth(1), { phone: '9876543210' })]);
    const entity = await fromTheWeb({ phones: ['9876543210'] }, { geo: geoOf(kmNorth(3)), place: placeOf(), located_at: new Date(Date.now() - 29 * day) });
    expect((await resolve(entity)).located?.point).toEqual(kmNorth(3));
    expect(places).not.toHaveBeenCalled();
    expect((await resolve(entity, true)).located?.point).toEqual(kmNorth(1));
    const old = { ...entity, located_at: new Date(Date.now() - 31 * day) };
    expect((await resolve(old)).located?.point).toEqual(kmNorth(1));
  });

  it('"nothing found" is not an answer to reuse', async () => {
    const entity = await fromTheWeb({}, { located_at: new Date() });
    await resolve(entity);
    expect(places).toHaveBeenCalledTimes(1);
    expect(await StrategicEntityModel.countDocuments({})).toBe(1);
  });
});
