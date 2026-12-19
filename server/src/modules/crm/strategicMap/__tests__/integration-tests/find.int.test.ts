import { ANDHERI, buildIndexes, CITY, contact, entityOf, find, instagram, lead, leadCounts, leadEntity, listed, names, north, outside, partnerHost, partnerVenue, place, post, profileOf, quietCity, USER_ID, viewer } from '../fixtures';
import { Types } from 'mongoose';
import { VenueLeadModel } from '@modules/crm/crm/crm.model';
import { heldPod } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicAuditModel, StrategicEntityModel, StrategicJobModel, StrategicShortlistModel } from '@modules/crm/strategic/strategic.model';
import { shortlistService } from '@modules/crm/strategic/strategic.shortlist';
import { BackgroundJobModel } from '@modules/platform/backgroundJob/backgroundJob.model';
import { MAP_LIMITS } from '../../strategicMap.constants';
import { StrategicGeocodeModel, StrategicMapModel, StrategicMatchModel } from '../../strategicMap.model';
import { refreshMap } from '../../strategicMap.refresh';
import { strategicMapService } from '../../strategicMap.service';

/** Who is around a record, from the CRM and the onboarded partners alone. */

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

/** The host of the spec: onboarded, with one finished event at a taproom in Andheri. */
async function drishti() {
  const host = await partnerHost('Drishti Agarwal');
  const taproom = await partnerVenue('Doolally Taproom', ANDHERI, { owner_phone: '9811100010', owner_email: 'doolally@example.test' });
  await heldPod('Paint and sip', { pod_hosts_id: [new Types.ObjectId(host.user_id)], venue_id: new Types.ObjectId(taproom) });
  await syncPartners('HOST');
  await syncPartners('VENUE');
  return { host, taproom, id: String((await entityOf(host.id))._id) };
}

describe('finding who is near a past event venue in Andheri, Mumbai', () => {
  it('lists the CRM venues inside the radius and nobody outside it', async () => {
    const { id } = await drishti();
    await lead('VENUE', 'Brew Yard', north(1));
    await lead('VENUE', 'Sea Deck', north(4.9));
    await lead('VENUE', 'Just Outside', north(5.1));
    await lead('VENUE', 'Bandra Hall', north(9));
    const map = await find(id);
    expect(map).toMatchObject({ status: 'READY', location_verified: true, radius_km: 5, total: 3, venues: 3, hosts: 0, centre: { source: 'EVENT_VENUE', label: 'Doolally Taproom', ...ANDHERI } });
    await expect(listed(id)).resolves.toEqual([
      ['Doolally Taproom', 0],
      ['Brew Yard', 1],
      ['Sea Deck', 4.9],
    ]);
  });

  it('follows the radius the person picks, up and down', async () => {
    const { id } = await drishti();
    await lead('VENUE', 'Brew Yard', north(1));
    await lead('VENUE', 'Bandra Hall', north(9));
    await find(id, { radius_km: 10 });
    await expect(names(id)).resolves.toEqual(['Doolally Taproom', 'Brew Yard', 'Bandra Hall']);
    await find(id, { radius_km: 1.5 });
    await expect(names(id)).resolves.toEqual(['Doolally Taproom', 'Brew Yard']);
    // The radius picked last is the one the next refresh uses.
    await expect(strategicMapService.refresh(viewer(), id)).resolves.toMatchObject({ radius_km: 1.5, total: 2 });
  });

  it('asks no AI, no search engine and no web page, starts no job and adds no lead, with every key missing', async () => {
    const { id } = await drishti();
    await lead('VENUE', 'Brew Yard', north(1));
    await lead('HOST', 'Meera', north(2));
    const before = await leadCounts();
    await expect(find(id)).resolves.toMatchObject({ total: 3 });
    for (const [name, service] of Object.entries({ ...outside, instagram })) {
      if (name !== 'geocode' && jest.isMockFunction(service)) expect([name, service.mock.calls.length]).toEqual([name, 0]);
    }
    await expect(leadCounts()).resolves.toEqual(before);
    await expect(StrategicJobModel.countDocuments()).resolves.toBe(0);
    await expect(BackgroundJobModel.countDocuments()).resolves.toBe(0);
  });

  it('says the same thing again without adding anything twice', async () => {
    const { id } = await drishti();
    await lead('VENUE', 'Brew Yard', north(1));
    await find(id);
    const first = await StrategicMatchModel.find({ anchor_id: id }).sort({ _id: 1 }).lean();
    const records = await StrategicEntityModel.countDocuments();
    await Promise.allSettled([find(id), find(id)]);
    await find(id);
    const second = await StrategicMatchModel.find({ anchor_id: id }).sort({ _id: 1 }).lean();
    expect(second.map((row) => String(row._id))).toEqual(first.map((row) => String(row._id)));
    await expect(StrategicEntityModel.countDocuments()).resolves.toBe(records);
    await expect(StrategicMapModel.countDocuments()).resolves.toBe(1);
  });

  it('takes out a lead that was deleted or moved away', async () => {
    const { id } = await drishti();
    const gone = await lead('VENUE', 'Brew Yard', north(1));
    const moved = await lead('VENUE', 'Sea Deck', north(2));
    await find(id);
    await VenueLeadModel.deleteOne({ _id: gone });
    await VenueLeadModel.collection.updateOne({ _id: new Types.ObjectId(moved) }, { $set: { geo: { type: 'Point', coordinates: [north(30).lng, north(30).lat] } } });
    await find(id);
    await expect(names(id)).resolves.toEqual(['Doolally Taproom']);
  });

  it('leaves shortlists already kept as they were', async () => {
    const { id, taproom } = await drishti();
    const venue = String((await entityOf(taproom))._id);
    await shortlistService.save(viewer(), { name: 'First round', anchor_id: id, entity_ids: [venue], note: 'Call first' });
    const before = await StrategicShortlistModel.find().lean();
    await find(id, { radius_km: 2 });
    await expect(StrategicShortlistModel.find().lean()).resolves.toEqual(before);
  });

  it('records who asked', async () => {
    const { id } = await drishti();
    await find(id);
    const rows = await StrategicAuditModel.find({ action: 'FIND_NEARBY' }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor: { id: USER_ID } });
  });
});

describe('every pairing', () => {
  async function street() {
    await lead('HOST', 'Meera', north(1));
    await lead('VENUE', 'Brew Yard', north(2));
    await lead('CREATOR', 'Kabir', north(3));
    await lead('COMMUNITY', 'Andheri Runners', north(4));
  }

  it.each(['HOST', 'VENUE', 'CREATOR', 'COMMUNITY', 'ECOMM'] as const)('a %s lead sees everybody around it', async (kind) => {
    await street();
    const centre = await leadEntity(kind, await lead(kind, 'Centre', ANDHERI));
    const map = await find(String(centre._id));
    expect(map).toMatchObject({ total: 4, hosts: 1, venues: 1, creators: 1, communities: 1, centre: { source: 'CRM_PIN' } });
    await expect(names(String(centre._id))).resolves.toEqual(['Meera', 'Brew Yard', 'Kabir', 'Andheri Runners']);
  });

  it('keeps to the types and categories asked for', async () => {
    await street();
    const art = String(new Types.ObjectId());
    await lead('VENUE', 'Art Barn', north(1), { category_ids: [art] });
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    await expect(find(id, { types: ['VENUE', 'CREATOR'] })).resolves.toMatchObject({ total: 3, creators: 1, venues: 2, hosts: 0, communities: 0 });
    await find(id, { types: ['VENUE'], category_ids: [art] });
    await expect(names(id)).resolves.toEqual(['Art Barn']);
  });

  it('never lists a lead the CRM could place only by its city', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    await lead('HOST', 'Somewhere in Mumbai', north(0.2), { precision: 'CITY' });
    await find(id);
    await expect(names(id)).resolves.toEqual([]);
  });
});

describe('one business, once', () => {
  it('shows an onboarded venue and its CRM leads as one, by phone or email', async () => {
    const { id } = await drishti();
    const phone = await lead('VENUE', 'Doolally Andheri', north(0.3), contact('+91 98111 00010'));
    const email = await lead('VENUE', 'Doolally Events', north(0.4), contact('9811100099', 'DOOLALLY@example.test'));
    await find(id);
    const rows = await StrategicMatchModel.find({ anchor_id: id }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Doolally Taproom', onboarding_status: 'ONBOARDED' });
    expect([String(rows[0]?.lead_id), ...(rows[0]?.also_lead_ids ?? []).map(String)].sort((a, b) => a.localeCompare(b))).toEqual([phone, email].sort((a, b) => a.localeCompare(b)));
  });

  it('keeps two branches that share only an Instagram account', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
    const instagram_link = 'https://www.instagram.com/brewyard/';
    await lead('VENUE', 'Brew Yard Andheri', north(1), { instagram_link });
    await lead('VENUE', 'Brew Yard Goregaon', north(4), { instagram_link });
    await find(id);
    await expect(names(id)).resolves.toEqual(['Brew Yard Andheri', 'Brew Yard Goregaon']);
  });

  it('never lists the centre, or another lead of the centre, as its own neighbour', async () => {
    const own = await lead('HOST', 'Meera', ANDHERI, contact('9811177777'));
    await lead('HOST', 'Meera Studio', north(1), contact('9811177777'));
    const id = String((await leadEntity('HOST', own))._id);
    await find(id);
    await expect(names(id)).resolves.toEqual([]);
  });

  it('knows an onboarded host by the phone on their CRM lead, and links the two', async () => {
    const { host, id } = await drishti();
    const leadId = await lead('HOST', 'Drishti', north(2), contact('9811100001'));
    const map = await find(id);
    expect(map.anchor).toMatchObject({ id, partner_id: host.id, crm_lead_id: leadId });
    await expect(strategicMapService.forLead(viewer(), 'HOST_LEAD', leadId)).resolves.toMatchObject({ anchor: { id }, status: 'READY', total: 1 });
  });

  it('finds the onboarded partner a lead became when it is mapped from the CRM', async () => {
    const { host } = await drishti();
    const leadId = await lead('HOST', 'Drishti', null, contact('9811100001'));
    const entity = await leadEntity('HOST', leadId);
    const map = await find(String(entity._id));
    expect(map.anchor.partner_id).toBe(host.id);
    expect(map.centre?.source).toBe('EVENT_VENUE');
  });
});

describe('when no address can be placed', () => {
  it('says location verification is required and lists nobody', async () => {
    const host = await partnerHost('New Host');
    await syncPartners('HOST');
    const id = String((await entityOf(host.id))._id);
    await expect(find(id)).resolves.toMatchObject({ status: 'UNRESOLVED', location_verified: false, centre: null, total: 0 });
  });

  it('keeps the earlier list when Google stops answering', async () => {
    const id = String((await leadEntity('VENUE', await lead('VENUE', 'Old Mill', null, { full_address: '4 Link Road, Andheri West' })))._id);
    await lead('VENUE', 'Brew Yard', north(1));
    outside.geocode.mockResolvedValue(place(ANDHERI));
    await expect(find(id)).resolves.toMatchObject({ status: 'READY', total: 1, centre: { source: 'CRM_ADDRESS' } });
    await StrategicGeocodeModel.deleteMany({});
    outside.geocode.mockResolvedValue(null);
    await expect(find(id)).resolves.toMatchObject({ total: 1 });
    await expect(names(id)).resolves.toEqual(['Brew Yard']);
  });

  it('asks Google for an address once', async () => {
    const id = String((await leadEntity('VENUE', await lead('VENUE', 'Old Mill', null, { full_address: '4 Link Road' })))._id);
    outside.geocode.mockResolvedValue(place(ANDHERI));
    await find(id);
    await find(id);
    expect(outside.geocode).toHaveBeenCalledTimes(1);
    expect(outside.geocode.mock.calls[0]?.[0]).toContain('4 Link Road');
  });

  it('does not take a place in another city, or a whole city, for an answer', async () => {
    const id = String((await leadEntity('VENUE', await lead('VENUE', 'Old Mill', null, { full_address: '4 Link Road' })))._id);
    outside.geocode.mockResolvedValue(place({ lat: 28.6, lng: 77.2 }, { city: 'Delhi', district: 'New Delhi', address: 'Link Road, Delhi' }));
    await expect(find(id)).resolves.toMatchObject({ status: 'UNRESOLVED' });
    outside.geocode.mockResolvedValue(place(ANDHERI, { precision: 'CITY' }));
    await StrategicGeocodeModel.deleteMany({});
    await expect(find(id)).resolves.toMatchObject({ status: 'UNRESOLVED' });
  });
});

describe('placing records that have only a written address', () => {
  it('puts a venue lead on the map by its address, and does not ask again', async () => {
    const { id } = await drishti();
    await lead('VENUE', 'Hidden Yard', north(20), { precision: 'CITY', full_address: '7 Yari Road' });
    outside.geocode.mockImplementation(async (address) => (address.startsWith('7 Yari Road') ? place(north(2)) : null));
    await find(id);
    await expect(names(id)).resolves.toEqual(['Doolally Taproom', 'Hidden Yard']);
    const asked = outside.geocode.mock.calls.length;
    await find(id);
    expect(outside.geocode).toHaveBeenCalledTimes(asked);
  });

  it('shows an onboarded host by their locality, never by their home', async () => {
    const { id } = await drishti();
    await partnerHost('Kabir Shah', { phone: '9811100055', email: 'kabir@example.test', full_address: '14 Private Lane, Andheri, Mumbai' });
    outside.geocode.mockResolvedValue(place(north(1.234)));
    await find(id);
    const row = await StrategicMatchModel.findOne({ anchor_id: id, name: 'Kabir Shah' }).lean();
    expect(row).toMatchObject({ precision: 'AREA' });
    expect(row?.lat).not.toBe(north(1.234).lat);
    expect(JSON.stringify(row)).not.toContain('Private Lane');
  });
});

describe('choosing the address', () => {
  it('measures from the one picked, and keeps it for the next refresh', async () => {
    const { id } = await drishti();
    await lead('HOST', 'Drishti', north(10), contact('9811100001'));
    await lead('VENUE', 'Far Yard', north(11));
    await find(id);
    const { options } = await strategicMapService.centres(viewer(), id, false);
    const pin = options.find((option) => option.source === 'CRM_PIN');
    await expect(find(id, { centre_key: pin?.key })).resolves.toMatchObject({ centre: { key: pin?.key, group: 'CRM' }, total: 1 });
    await expect(names(id)).resolves.toEqual(['Far Yard']);
    await expect(strategicMapService.refresh(viewer(), id)).resolves.toMatchObject({ centre: { key: pin?.key } });
  });

  it('refuses an address the record does not have, and lets go of the map', async () => {
    const { id } = await drishti();
    await expect(find(id, { centre_key: 'not-an-address' })).rejects.toThrow();
    await expect(find(id)).resolves.toMatchObject({ status: 'READY' });
  });

  it('measures from the venue an Instagram post names, known from the CRM', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Drishti', null, { instagram_link: 'https://www.instagram.com/drishti.makes/' })))._id);
    await lead('VENUE', 'Doolally Taproom - Andheri', ANDHERI);
    instagram.mockResolvedValue(profileOf({ media: [post('Paint and sip!\n📍 Doolally Taproom, Andheri West, Mumbai')] }));
    const { options } = await strategicMapService.centres(viewer(), id, false);
    const social = options.find((option) => option.group === 'INSTAGRAM');
    const map = await find(id, { centre_key: social?.key });
    expect(map.centre).toMatchObject({ source: 'INSTAGRAM_POST', ...ANDHERI });
    // The post is gone later: the address somebody chose stays.
    instagram.mockResolvedValue(profileOf({ status: 'UNAVAILABLE' }));
    await expect(strategicMapService.refresh(viewer(), id)).resolves.toMatchObject({ centre: { source: 'INSTAGRAM_POST' }, total: 1 });
  });
});

describe('two people at once', () => {
  it('tells the second to wait; a lock left by a crash runs out', async () => {
    const { id } = await drishti();
    await find(id);
    await StrategicMapModel.updateOne({ anchor_id: id }, { $set: { locked_until: new Date(Date.now() + 60_000) } });
    await expect(find(id)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    await StrategicMapModel.updateOne({ anchor_id: id }, { $set: { locked_until: new Date(Date.now() - 1) } });
    await expect(find(id)).resolves.toMatchObject({ status: 'READY' });
  });

  it('passes on a database error as it is', async () => {
    const { id } = await drishti();
    const entity = (await StrategicEntityModel.findById(id).lean()) as never;
    jest.spyOn(StrategicMapModel, 'findOneAndUpdate').mockReturnValue({ lean: () => Promise.reject(new Error('database is away')) } as never);
    await expect(refreshMap(entity, {}, { actor: { id: USER_ID, name: 'Asha' }, instagram: 'READ', default_radius_km: 5 })).rejects.toThrow('database is away');
  });
});

it('keeps the nearest when there are more than a list holds, and says so', async () => {
  const id = String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
  const step = 4 / (MAP_LIMITS.perType + 5);
  const many = Array.from({ length: MAP_LIMITS.perType + 5 }, (_row, index) => ({
    venue_name: `Venue ${index}`,
    city: CITY,
    full_address: 'Andheri',
    geo: { type: 'Point', coordinates: [north(step * index).lng, north(step * index).lat] },
    geo_precision: 'PIN',
    geo_checked_at: new Date(),
  }));
  await VenueLeadModel.collection.insertMany(many as never);
  await expect(find(id, { types: ['VENUE'] })).resolves.toMatchObject({ total: MAP_LIMITS.perType, truncated: true });
  await expect(StrategicMatchModel.exists({ anchor_id: id, name: `Venue ${MAP_LIMITS.perType + 4}` })).resolves.toBeNull();
});
