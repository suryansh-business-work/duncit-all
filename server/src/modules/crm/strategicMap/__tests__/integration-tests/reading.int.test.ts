import { ANDHERI, buildIndexes, called, CITY, contact, entityOf, find, instagram, lead, leadEntity, north, outside, partnerHost, partnerVenue, place, post, profileOf, quietCity, viewer } from '../fixtures';
import { Types } from 'mongoose';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { cityViewer, community, heldPod, routesAnswer } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicEntityModel, StrategicShortlistModel } from '@modules/crm/strategic/strategic.model';
import { shortlistService } from '@modules/crm/strategic/strategic.shortlist';
import { StrategicMatchModel } from '../../strategicMap.model';
import { measureRoutes } from '../../strategicMap.routes';
import { strategicMapService as service } from '../../strategicMap.service';

/** Reading a nearby list: its CRM side live, its filters, its addresses, routes, scores, contacts and shortlists. */

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

const DAY = 24 * 60 * 60 * 1000;
const anchorLead = async () => String((await leadEntity('HOST', await lead('HOST', 'Centre', ANDHERI)))._id);
const rowsOf = async (id: string, query: Parameters<typeof service.matches>[2] = null) => (await service.matches(viewer(), id, query)).rows;
const namesOf = async (id: string, query: Parameters<typeof service.matches>[2]) => (await rowsOf(id, query)).map((row) => row.name).sort((a, b) => a.localeCompare(b));
const filter = (field: string, op: string, value: string) => ({ filters: [{ field, op, value }] }) as unknown as Parameters<typeof service.matches>[2];

describe('the CRM status on a list', () => {
  it('is the lead as it is now, with who is on it and whether somebody is working on it', async () => {
    const id = await anchorLead();
    const assigned = await lead('VENUE', 'Assigned', north(1), { lead_status: 'Negotiation', assigned_to: 'Ravi' });
    const recent = await lead('VENUE', 'Called', north(1.1), { lead_status: 'Contacted' });
    const stale = await lead('VENUE', 'Called Long Ago', north(1.2), { lead_status: 'Contacted' });
    await lead('VENUE', 'Follow-up Booked', north(1.3), { next_follow_up_date: new Date(Date.now() + DAY) });
    await lead('VENUE', 'Won Already', north(1.4), { lead_status: 'Won', assigned_to: 'Ravi' });
    await lead('VENUE', 'Untouched', north(1.5));
    await called('VENUE', recent, 2);
    await called('VENUE', stale, 40);
    await find(id);
    await expect(namesOf(id, filter('in_progress', 'is_true', ''))).resolves.toEqual(['Assigned', 'Called', 'Follow-up Booked']);
    const map = await service.map(viewer(), id);
    expect(map).toMatchObject({ in_progress: 3, total: 6 });
    expect(map.crm_statuses).toEqual(expect.arrayContaining(['Contacted', 'Negotiation', 'Won']));

    // Somebody closes the lead in the CRM: the list says so at once, with nothing made again.
    await VenueLeadModel.updateOne({ _id: assigned }, { $set: { lead_status: 'Lost' } });
    const [row] = await rowsOf(id, filter('crm_status', 'eq', 'Lost'));
    expect(row).toMatchObject({ name: 'Assigned', crm_status: 'Lost', crm_tone: 'ERROR', assigned_to: 'Ravi', in_progress: false, crm_lead_id: assigned });
    expect(row.crm_url).toContain(assigned);
    const [calledRow] = await rowsOf(id, { search: 'Called Long' });
    expect(calledRow.last_activity_at).not.toBeNull();
  });

  it('leaves out a lead deleted since, and keeps the partner it became', async () => {
    const id = await anchorLead();
    const gone = await lead('VENUE', 'Gone', north(1));
    const of = await lead('VENUE', 'Doolally Andheri', north(2), contact('9811100002'));
    await partnerVenue('Doolally Taproom', north(2));
    await find(id);
    await VenueLeadModel.deleteMany({ _id: { $in: [gone, of] } });
    const rows = await rowsOf(id);
    expect(rows).toMatchObject([{ name: 'Doolally Taproom', crm_status: '', crm_tone: '', crm_lead_id: null, crm_url: null, onboarding_status: 'ONBOARDED' }]);
    expect(rows[0].partner_url).toContain('venue');
  });

  it('reads a stage nobody lists any more without a colour of its own', async () => {
    const id = await anchorLead();
    const venue = await lead('VENUE', 'Brew Yard', north(1));
    await find(id);
    await VenueLeadModel.collection.updateOne({ _id: new Types.ObjectId(venue) }, { $set: { lead_status: 'Old Stage' } });
    await expect(rowsOf(id)).resolves.toMatchObject([{ crm_status: 'Old Stage', crm_tone: 'NEUTRAL' }]);
    await find(id);
    expect((await rowsOf(id))[0].breakdown.find((row) => row.factor === 'crm_status')).toMatchObject({ reason: 'STAGE_OPEN' });
  });
});

describe('the filters of a list', () => {
  it('narrow by type, quality, distance, onboarding and contact, and sort', async () => {
    const id = await anchorLead();
    await lead('VENUE', 'Good', north(1), { quality: { score: 80, qualification: 'QUALIFIED' }, ...contact('9811100031') });
    await lead('VENUE', 'Poor', north(3), { quality: { score: 20, qualification: 'UNQUALIFIED' } });
    await lead('HOST', 'Meera', north(2));
    await partnerVenue('Doolally Taproom', north(4));
    await find(id);
    await expect(namesOf(id, filter('quality_score', 'gte', '50'))).resolves.toEqual(['Good']);
    await expect(namesOf(id, filter('entity_type', 'eq', 'HOST'))).resolves.toEqual(['Meera']);
    await expect(namesOf(id, filter('distance_km', 'lte', '2.5'))).resolves.toEqual(['Good', 'Meera']);
    await expect(namesOf(id, filter('onboarding_status', 'eq', 'ONBOARDED'))).resolves.toEqual(['Doolally Taproom']);
    expect((await rowsOf(id, { sort_by: 'distance_km', sort_dir: 'asc' } as never)).map((row) => row.name)).toEqual(['Good', 'Meera', 'Poor', 'Doolally Taproom']);
    expect(await rowsOf(id, { search: 'good' })).toMatchObject([{ quality_score: 80, has_contact: true, distance_km: 1 }]);
    await expect(service.pins(viewer(), id, filter('entity_type', 'eq', 'HOST'))).resolves.toMatchObject({ total: 1, radius_km: 5, centre: ANDHERI, pins: [{ name: 'Meera', distance_km: 2 }] });
  });

  it('find one record by its id, for the row opened from the map', async () => {
    const id = await anchorLead();
    await lead('VENUE', 'One', north(1));
    await lead('VENUE', 'Two', north(2));
    await find(id);
    const [, two] = await rowsOf(id, { sort_by: 'distance_km', sort_dir: 'asc' } as never);
    await expect(rowsOf(id, filter('record_id', 'eq', two.record_id))).resolves.toMatchObject([{ record_id: two.record_id, name: 'Two' }]);
    await expect(rowsOf(id, filter('record_id', 'eq', String(new Types.ObjectId())))).resolves.toEqual([]);
  });

  it('give every pin of a long list, page after page', async () => {
    const id = await anchorLead();
    const many = Array.from({ length: 130 }, (_row, index) => ({ venue_name: `Venue ${index}`, city: CITY, full_address: 'Andheri', geo: { type: 'Point', coordinates: [ANDHERI.lng, north(index / 50).lat] }, geo_precision: 'PIN', geo_checked_at: new Date() }));
    await VenueLeadModel.collection.insertMany(many as never);
    await find(id);
    const { pins, total } = await service.pins(viewer(), id, null);
    expect(total).toBe(130);
    expect(new Set(pins.map((pin) => pin.record_id)).size).toBe(130);
  });

  it('say nothing is mapped yet for a record nobody mapped', async () => {
    const id = await anchorLead();
    await expect(service.map(viewer(), id)).resolves.toMatchObject({ status: 'NEVER', location_verified: false, total: 0, radius_km: 5, types: ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'], next_refresh_at: null, can_manage: true });
    await expect(service.map(cityViewer(CITY), id)).resolves.toMatchObject({ can_manage: false });
    await expect(service.pins(viewer(), id, null)).resolves.toMatchObject({ centre: null, radius_km: 5, pins: [] });
  });
});

describe('the anchors', () => {
  it('are the onboarded partners of one type, each with how its list stands', async () => {
    const venue = await partnerVenue('Doolally Taproom', ANDHERI);
    await partnerVenue('No List Yet', north(3), { owner_phone: '9811100003', owner_email: 'two@example.test' });
    await syncPartners('VENUE');
    await find(String((await entityOf(venue))._id), { radius_km: 2 });
    const { rows, total } = await service.anchors(viewer(), 'VENUE', { sort_by: 'name', sort_dir: 'asc' } as never);
    expect(total).toBe(2);
    expect(rows).toMatchObject([
      { record: { name: 'Doolally Taproom' }, status: 'READY', location_verified: true, centre_label: 'Doolally Taproom', centre_source: 'REGISTERED_ADDRESS', radius_km: 2, total: 0 },
      { record: { name: 'No List Yet' }, status: 'NEVER', location_verified: false, centre_label: '', centre_source: null, radius_km: null, total: 0, refreshed_at: null },
    ]);
    await expect(service.anchors(viewer(), 'VENUE', filter('status', 'eq', 'READY'))).resolves.toMatchObject({ total: 1 });
    await expect(service.anchors(cityViewer('Pune'), 'VENUE', null)).resolves.toMatchObject({ total: 0 });
  });
});

describe('the addresses on offer', () => {
  it('are grouped by where they come from: onboarding, past events, CRM and Instagram', async () => {
    const host = await partnerHost('Drishti Agarwal', { full_address: '9 Home Lane, Versova, Mumbai' });
    const [taproom, attic] = [await partnerVenue('Doolally Taproom', ANDHERI), await partnerVenue('The Attic', north(2))];
    const held = (venue: string) => heldPod('Paint and sip', { pod_hosts_id: [new Types.ObjectId(host.user_id)], venue_id: new Types.ObjectId(venue) });
    await Promise.all([held(taproom), held(taproom), held(attic), held(String(new Types.ObjectId()))]);
    await syncPartners('HOST');
    await lead('HOST', 'Drishti', north(5), { ...contact('9811100001'), instagram_link: 'https://www.instagram.com/drishti.makes/' });
    instagram.mockResolvedValue(profileOf({ media: [post('📍 Brew Yard, Bandra West, Mumbai')] }));
    const id = String((await entityOf(host.id))._id);
    const { options, instagram: note, anchor } = await service.centres(viewer(), id, true);
    expect(options.map(({ group, source, label, uses }) => [group, source, label, uses])).toEqual([
      ['ONBOARDING', 'REGISTERED_ADDRESS', 'Drishti Agarwal', 0],
      ['EVENT', 'EVENT_VENUE', 'Doolally Taproom', 2],
      ['EVENT', 'EVENT_VENUE', 'The Attic', 1],
      ['CRM', 'CRM_PIN', 'Drishti Agarwal', 0],
      ['CRM', 'CRM_AREA', 'Drishti Agarwal', 0],
      ['INSTAGRAM', 'INSTAGRAM_POST', '@drishti.makes', 1],
    ]);
    expect(options[0]).toMatchObject({ is_private: true, lat: null });
    expect(note).toEqual({ handle: 'drishti.makes', status: 'READ', message: '' });
    expect(anchor.partner_id).toBe(host.id);
    expect(instagram).toHaveBeenCalledWith('drishti.makes', expect.objectContaining({ refresh: true, cache_only: false }));
    expect(outside.geocode).not.toHaveBeenCalled();
    // Once a list is made, the address it is measured from is the one marked.
    await find(id, { centre_key: 'crm-pin' });
    const again = await service.centres(viewer(), id, false);
    expect(again.options.filter((option) => option.selected).map((option) => option.key)).toEqual(['crm-pin']);
  });

  it('say why Instagram could not be read, and still offer the rest', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Drishti', ANDHERI, { instagram_link: 'https://www.instagram.com/drishti.makes/' })))._id);
    instagram.mockResolvedValue(profileOf({ status: 'UNAVAILABLE', diagnostics: [{ message: 'This account is private.' }] as never }));
    await expect(service.centres(viewer(), id, false)).resolves.toMatchObject({ instagram: { status: 'UNREADABLE', message: 'This account is private.' }, options: [{ key: 'crm-pin' }, { key: 'crm-area' }] });
    instagram.mockResolvedValue(profileOf({ status: 'UNAVAILABLE' }));
    await expect(service.centres(viewer(), id, false)).resolves.toMatchObject({ instagram: { message: '' } });
  });

  it('keep a home address from people who may not open contacts', async () => {
    const host = await partnerHost('Drishti Agarwal', { full_address: '9 Home Lane, Versova, Mumbai' });
    await syncPartners('HOST');
    await StrategicEntityModel.updateOne({ partner_id: host.id }, { $set: { city: CITY } });
    const id = String((await entityOf(host.id))._id);
    outside.geocode.mockResolvedValue(place({ lat: 19.12345, lng: 72.81234 }));
    await find(id);
    await expect(service.map(viewer(), id)).resolves.toMatchObject({ centre: { address: '9 Home Lane, Versova, Mumbai', lat: 19.12345, precision: 'EXACT' } });
    await expect(service.map(cityViewer(CITY), id)).resolves.toMatchObject({ centre: { address: '', lat: 19.12, lng: 72.81, precision: 'AREA', is_private: true } });
  });

  it('include a community club’s locality and the venues its pods were held at', async () => {
    const club = await community('Andheri Runners');
    const venue = await partnerVenue('Doolally Taproom', null);
    await heldPod('Morning run', { club_id: new Types.ObjectId(club), venue_id: new Types.ObjectId(venue) });
    await syncPartners('COMMUNITY');
    const { options } = await service.centres(viewer(), String((await entityOf(club))._id), false);
    expect(options).toMatchObject([
      { source: 'REGISTERED_ADDRESS', address: 'Indiranagar, Bengaluru', lat: null },
      { source: 'EVENT_VENUE', label: 'Doolally Taproom', lat: null },
    ]);
  });

  it('are placed one by one until one can be, when nobody picked', async () => {
    const id = String((await leadEntity('VENUE', await lead('VENUE', 'Old Mill', null, { full_address: '4 Link Road' })))._id);
    outside.geocode.mockImplementation(async (address) => (address.startsWith('4 Link Road') ? null : place(ANDHERI, { precision: 'AREA' })));
    await expect(service.resolveCentre(viewer(), id, null)).resolves.toMatchObject({ resolved: true, centre: { source: 'CRM_AREA', precision: 'AREA' } });
    await expect(service.resolveCentre(viewer(), id, 'crm-address')).resolves.toMatchObject({ resolved: false, centre: null });
    await expect(StrategicMatchModel.countDocuments()).resolves.toBe(0);
  });

  it('look an Instagram place up among the venues Duncit knows, and ask Google for the rest', async () => {
    const id = String((await leadEntity('HOST', await lead('HOST', 'Drishti', null, { instagram_link: 'https://www.instagram.com/drishti.makes/' })))._id);
    const place1 = await partnerVenue('Quirky Barn', north(1));
    await syncPartners('VENUE');
    await StrategicEntityModel.updateOne({ partner_id: place1 }, { $set: { city: CITY, area: 'Andheri West' } });
    await lead('VENUE', 'Quirky Barn', north(1.1));
    await lead('VENUE', 'Velvet Attic', north(8), { precision: 'AREA', full_address: '2 Attic Street' });
    instagram.mockResolvedValue(profileOf({ media: [post('📍 Quirky Barn, Andheri West'), post('📍 Velvet Attic, Mumbai'), post('📍 Some New Hall, Juhu, Mumbai'), post('📍 A B C, Goa')] }));
    outside.geocode.mockImplementation(async (address) => {
      if (address.startsWith('2 Attic Street')) return place(north(7));
      return address.startsWith('Some New Hall') ? place(north(3)) : null;
    });
    const { options } = await service.centres(viewer(), id, false);
    const centreOf = async (words: string) => (await service.resolveCentre(viewer(), id, options.find((option) => option.address.includes(words))?.key ?? '')).centre;
    await expect(centreOf('Quirky')).resolves.toMatchObject({ ...north(1), city: CITY, precision: 'EXACT' });
    await expect(centreOf('Velvet')).resolves.toMatchObject({ ...north(7), precision: 'EXACT' });
    await expect(centreOf('New Hall')).resolves.toMatchObject({ ...north(3), precision: 'EXACT' });
    await expect(centreOf('Goa')).resolves.toBeNull();
    // With no better answer from Google, the venue stays where the CRM put it.
    outside.geocode.mockResolvedValue(null);
    const other = String((await leadEntity('HOST', await lead('HOST', 'Kabir', null, { instagram_link: 'https://www.instagram.com/kabir/' })))._id);
    await lead('VENUE', 'Copper Loft', north(6), { precision: 'AREA', full_address: '8 Copper Street' });
    instagram.mockResolvedValue(profileOf({ media: [post('📍 Copper Loft, Andheri')] }));
    const [only] = (await service.centres(viewer(), other, false)).options.filter((option) => option.group === 'INSTAGRAM');
    await expect(service.resolveCentre(viewer(), other, only.key)).resolves.toMatchObject({ centre: { precision: 'AREA', lat: north(6).lat } });
  });
});

describe('driving and walking', () => {
  it('are measured by Google for the places asked about, kept apart from the straight line, and not asked twice', async () => {
    const id = await anchorLead();
    const near = String((await leadEntity('VENUE', await lead('VENUE', 'Brew Yard', north(1))))._id);
    const far = String((await leadEntity('VENUE', await lead('VENUE', 'Bandra Hall', north(19))))._id);
    await find(id, { radius_km: 20 });
    routesAnswer(2400, '600s');
    const { matches, notes } = await service.measure(viewer(), id, [near, far]);
    expect(notes).toEqual([]);
    expect(matches).toMatchObject([
      { name: 'Brew Yard', distance_km: 1, driving: { distance_km: 2.4, minutes: 10 }, walking: { distance_km: 2.4 } },
      { name: 'Bandra Hall', driving: { distance_km: 2.4 }, walking: null },
    ]);
    const asked = outside.routes.mock.calls.length;
    await service.measure(viewer(), id, [near, far]);
    expect(outside.routes).toHaveBeenCalledTimes(asked);
    // Made again from the same place they stay; from another place they are gone.
    await find(id);
    expect((await rowsOf(id, { search: 'Brew' }))[0].driving).not.toBeNull();
    const hostLead = (await HostLeadModel.findOne({ host_name: 'Centre' }))?._id;
    await HostLeadModel.collection.updateOne({ _id: hostLead as never }, { $set: { geo: { type: 'Point', coordinates: [ANDHERI.lng, north(0.5).lat] } } });
    await find(id);
    expect((await rowsOf(id, { search: 'Brew' }))[0]).toMatchObject({ distance_km: 0.5, driving: null, walking: null });
  });

  it('are left out with the reason when Google does not answer or has no road', async () => {
    const id = await anchorLead();
    const near = String((await leadEntity('VENUE', await lead('VENUE', 'Brew Yard', north(1))))._id);
    await find(id);
    const silent = await service.measure(viewer(), id, [near]);
    expect(silent.notes.length).toBeGreaterThan(0);
    expect(silent.matches).toMatchObject([{ distance_km: 1, driving: null, walking: null }]);
    outside.env.mockResolvedValue('maps-key');
    outside.routes.mockResolvedValue({ ok: true, json: async () => [] } as never);
    const none = await service.measure(viewer(), id, [near]);
    expect(none.notes).toEqual(['Google has no driving route to 1 of these places.', 'Google has no walking route to 1 of these places.']);
  });

  it('need a list first, and 1 to 25 places', async () => {
    const id = await anchorLead();
    await expect(service.measure(viewer(), id, ['x'])).rejects.toThrow('Find nearby matches first');
    await find(id);
    await expect(service.measure(viewer(), id, [])).rejects.toThrow('Pick 1 to 25');
    await expect(service.measure(viewer(), id, Array.from({ length: 26 }, (_row, index) => String(index)))).rejects.toThrow('Pick 1 to 25');
    await expect(measureRoutes({ anchor_id: id, centre: null } as never, ['nobody'])).resolves.toEqual([]);
  });
});

describe('the score of one record', () => {
  it('is worked out from the CRM as it is now, also outside the radius', async () => {
    const id = await anchorLead();
    const venueLead = await lead('VENUE', 'Bandra Hall', north(9), { quality: { score: 50 } });
    const record = String((await leadEntity('VENUE', venueLead))._id);
    await find(id);
    const before = await service.score(viewer(), id, record);
    expect(before).toMatchObject({ distance_km: 9, inside_radius: false, distance_approximate: false, rules_version: 1, record: { name: 'Bandra Hall' } });
    await VenueLeadModel.updateOne({ _id: venueLead }, { $set: { lead_status: 'Won' } });
    expect((await service.score(viewer(), id, record)).score).toBeGreaterThan(before.score);
  });

  it('is refused for the centre itself, before a list, and for a place nobody knows', async () => {
    const id = await anchorLead();
    const lost = String((await leadEntity('VENUE', await lead('VENUE', 'Nowhere', null)))._id);
    await expect(service.score(viewer(), id, id)).rejects.toThrow('two different records');
    await expect(service.score(viewer(), id, lost)).rejects.toThrow('Find nearby matches first');
    await find(id);
    await expect(service.score(viewer(), id, lost)).rejects.toThrow('Location verification required');
  });
});

describe('contacts', () => {
  it('are those of the record and of the other leads that are the same business, each once', async () => {
    const id = await anchorLead();
    const venue = await partnerVenue('Doolally Taproom', north(1), { owner_phone: '9811100010', owner_email: 'doolally@example.test' });
    await lead('VENUE', 'Doolally Andheri', north(1), { ...contact('9811100010', 'desk@example.test'), website: 'https://doolally.in', instagram_link: 'https://www.instagram.com/doolally/' });
    await lead('VENUE', 'Doolally Events', north(1), { contacts: [{ name: 'Events', mobile_number: '9811100010' }, { name: 'Kabir', mobile_number: '9811100088' }] });
    await find(id);
    const [row] = await rowsOf(id);
    expect(row).toMatchObject({ partner_id: venue, other_leads: 1 });
    const found = await service.contact(viewer(), id, row.record_id);
    expect(found).toMatchObject({ website: 'https://doolally.in', instagram_url: 'https://www.instagram.com/doolally/' });
    // The owner's number is on the partner, on their account and on a lead; each way to reach somebody shows once.
    const ways = found.contacts.map((one) => `${one.phone}|${one.email}`);
    expect(new Set(ways).size).toBe(ways.length);
    expect(ways).toEqual(expect.arrayContaining(['9811100010|doolally@example.test', '9811100010|desk@example.test', '9811100088|']));
  });

  it('are refused for a record that is not on the list, and empty for one with none', async () => {
    const id = await anchorLead();
    await lead('HOST', 'Meera', north(1));
    const away = String((await leadEntity('HOST', await lead('HOST', 'Ravi', north(30))))._id);
    await find(id);
    await expect(service.contact(viewer(), id, away)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(service.contact(viewer(), id, (await rowsOf(id))[0].record_id)).resolves.toMatchObject({ contacts: [], website: '', instagram_url: '' });
  });
});

describe('shortlists', () => {
  it('keep chosen matches, creators included, and replace themselves by id', async () => {
    const id = await anchorLead();
    const creator = String((await leadEntity('CREATOR', await lead('CREATOR', 'Kabir', north(1))))._id);
    const venue = String((await leadEntity('VENUE', await lead('VENUE', 'Brew Yard', north(2))))._id);
    await find(id);
    const kept = await service.saveShortlist(viewer(), { name: 'First round', anchor_id: id, record_ids: [venue, creator], note: 'Call Monday' });
    expect(kept).toMatchObject({ name: 'First round', note: 'Call Monday', created_by: 'Asha Rao', records: [{ name: 'Brew Yard' }, { name: 'Kabir', entity_type: 'CREATOR' }] });
    await service.saveShortlist(viewer(), { id: kept.id, name: 'Second round', anchor_id: id, record_ids: [creator] });
    await expect(service.shortlists(viewer(), id)).resolves.toMatchObject([{ id: kept.id, name: 'Second round', records: [{ name: 'Kabir' }] }]);
  });

  it('never lose a creator when an older screen that cannot show creators saves the list again', async () => {
    const id = await anchorLead();
    const creator = String((await leadEntity('CREATOR', await lead('CREATOR', 'Kabir', north(1))))._id);
    const venue = String((await leadEntity('VENUE', await lead('VENUE', 'Brew Yard', north(2))))._id);
    const kept = await service.saveShortlist(viewer(), { name: 'First', anchor_id: id, record_ids: [venue, creator] });
    const old = await shortlistService.save(viewer(), { id: kept.id, name: 'First', anchor_id: id, entity_ids: [venue] });
    expect(JSON.stringify(old)).not.toContain('Kabir');
    const doc = await StrategicShortlistModel.findById(kept.id).lean();
    expect(new Set(doc?.entity_ids)).toEqual(new Set([venue, creator]));
  });
});
