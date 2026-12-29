import { ANDHERI, buildIndexes, CITY, entityOf, find, lead, leadEntity, north, outside, partnerHost, partnerVenue, quietCity, viewer } from '../fixtures';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { heldPod } from '@modules/crm/strategic/__tests__/fixtures.upper';
import { syncPartners } from '@modules/crm/strategic/strategic.entities';
import { StrategicAuditModel, StrategicEntityModel } from '@modules/crm/strategic/strategic.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { areaScope, countAreaUsers } from '../../strategicMap.area';
import { StrategicMapModel, StrategicMapSettingsModel } from '../../strategicMap.model';
import { strategicMapService } from '../../strategicMap.service';

/** Who is inside a zone: the onboarded hosts and venues, and the members who booked or picked a place in it. */

beforeAll(buildIndexes);
beforeEach(quietCity);
afterEach(() => jest.restoreAllMocks());

type Zone = { zone_name: string; lat?: number; lng?: number };

async function city(name: string, at: { lat: number; lng: number } | null, zones: Zone[] = []): Promise<Types.ObjectId> {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  const doc = await LocationModel.create({
    location_id: `loc-${slug}`,
    location_name: name,
    city: name,
    state: 'Maharashtra',
    location_image: 'https://img.duncit.com/m.png',
    location_pincode: '400053',
    location_zones: zones,
    ...at,
  });
  return doc._id as Types.ObjectId;
}

/** Mumbai, its centre 8 km south of Andheri, with one area inside the radius, one outside and one Google cannot place. */
const mumbai = () => city(CITY, north(-8), [{ zone_name: 'Andheri West', ...north(0.5) }, { zone_name: 'Thane West', ...north(25) }, { zone_name: 'Versova' }]);

async function member(first_name: string, pick: { city?: Types.ObjectId; zone?: string; deleted?: boolean } = {}): Promise<Types.ObjectId> {
  const doc = await UserModel.create({
    auth: { email: `${first_name.toLowerCase()}@example.test` },
    profile: {
      first_name,
      last_name: 'Shah',
      username: first_name.toLowerCase(),
      selected_location_id: pick.city ?? null,
      selected_zone_name: pick.zone ?? '',
    },
    ...(pick.deleted ? { metadata: { deleted_at: new Date() } } : {}),
  });
  return doc._id as Types.ObjectId;
}

async function pod(title: string, over: Record<string, unknown>): Promise<Types.ObjectId> {
  await heldPod(title, over);
  return (await PodModel.findOne({ pod_title: title }).orFail())._id as Types.ObjectId;
}

const books = (user_id: Types.ObjectId, pod_id: Types.ObjectId, over: Record<string, unknown> = {}) => PodMemberModel.create({ user_id, pod_id, ...over });

/** An onboarded venue with no coordinates of its own. */
const venueWithoutPin = async (name: string): Promise<Types.ObjectId> => new Types.ObjectId(await partnerVenue(name, null));

/** A zone with one onboarded host and venue and ten members, four of whom count. */
async function zoneWorld() {
  const location = await mumbai();
  await city('Pune', { lat: 18.5204, lng: 73.8567 }, [{ zone_name: 'Baner', lat: 18.559, lng: 73.7868 }]);
  await city('Nowhere', null);

  const taproom = new Types.ObjectId(await partnerVenue('Doolally Taproom', north(1)));
  const lounge = await partnerVenue('Sea Lounge', north(3), { owner_phone: '9811100020', owner_email: 'lounge@example.test' });
  const unplaced = await venueWithoutPin('Pop Up Room');
  const mapped = await venueWithoutPin('Mapped Loft');
  // Inside the square around the centre, outside the circle.
  const corner = new Types.ObjectId(await partnerVenue('Corner House', { lat: ANDHERI.lat + 0.04, lng: ANDHERI.lng + 0.042 }));
  const far = new Types.ObjectId(await partnerVenue('Thane Hall', north(30)));
  await syncPartners('VENUE');
  // Its own record has no pin, but its address was placed on the map.
  await StrategicEntityModel.updateOne({ partner_id: String(mapped) }, { $set: { geo: { type: 'Point', coordinates: [ANDHERI.lng, north(2).lat] } } });

  const atTaproom = await pod('Paint and sip', { venue_id: taproom });
  const byArea = await pod('Area walk', { venue_id: null, location_id: location, zone_name: 'Andheri West' });
  const atUnplaced = await pod('Pop up jam', { venue_id: unplaced, location_id: location, zone_name: 'Andheri West' });
  const atMapped = await pod('Loft reading', { venue_id: mapped });
  const atCorner = await pod('Corner quiz', { venue_id: corner });
  const atFar = await pod('Thane run', { venue_id: far, location_id: location, zone_name: 'Andheri West' });
  const testPod = await pod('Staff rehearsal', { venue_id: taproom, is_test: true });

  const bina = await member('Bina');
  await books(bina, atTaproom, { joined_at: new Date('2026-12-01T10:00:00.000Z') });
  await books(bina, atUnplaced, { joined_at: new Date('2026-12-05T10:00:00.000Z') });
  await member('Chirag', { city: location, zone: 'Andheri West' });
  const deepa = await member('Deepa', { city: location, zone: 'Andheri West' });
  await books(deepa, byArea);
  await books(await member('Kiran'), atMapped);

  await books(await member('Esha'), atTaproom, { status: 'BACKED_OUT' });
  await books(await member('Farid', { city: location, zone: 'Andheri West', deleted: true }), atTaproom);
  await books(await member('Gita'), testPod);
  const hari = await member('Hari');
  await books(hari, atCorner);
  await books(hari, atFar);
  await member('Indu', { city: location });
  await member('Jai', { city: location, zone: 'Thane West' });

  const host = await partnerHost('Drishti Agarwal');
  await heldPod('Open mic', { pod_hosts_id: [new Types.ObjectId(host.user_id)], venue_id: taproom });
  await syncPartners('HOST');
  const idOf = async (partner: unknown) => String((await entityOf(String(partner)))._id);
  return { host: await idOf(host.id), taproom: await idOf(taproom), lounge: await idOf(lounge) };
}

async function barn() {
  const id = await lead('VENUE', 'The Barn', ANDHERI);
  return String((await leadEntity('VENUE', id))._id);
}

const SETTINGS = { auto_refresh: false, every_days: 7, run_time: '06:00', default_radius_km: 5 };

describe('the zone counted with a list', () => {
  it('counts members who booked or picked a place inside the radius, each once', async () => {
    await zoneWorld();
    const anchor = await barn();
    const { area } = await find(anchor);
    expect(area).toMatchObject({ users: 4, booked_users: 3, selected_users: 2, city_only_users: 1, city_only_city: CITY, levels: 12 });
  });

  it('counts onboarded hosts and venues apart from the leads still to be onboarded', async () => {
    await zoneWorld();
    await lead('HOST', 'Meera', north(1));
    const anchor = await barn();
    await lead('VENUE', 'Brew Yard', north(2));
    const { area } = await find(anchor);
    // The Barn is a lead itself, so it is not one of the onboarded venues.
    expect(area).toMatchObject({ hosts: 1, host_leads: 1, venues: 2, venue_leads: 1 });
  });

  it('counts an onboarded anchor among its own kind, whatever types the list shows', async () => {
    const { host } = await zoneWorld();
    const { area } = await find(host, { types: ['VENUE'] });
    expect(area).toMatchObject({ hosts: 1, host_leads: 0, venues: 2 });
  });

  it('has no city to count apart and nobody picked where Duncit has no city', async () => {
    const anchor = await barn();
    const { area } = await find(anchor);
    expect(area).toMatchObject({ users: 0, booked_users: 0, selected_users: 0, city_only_users: 0, city_only_city: '', level: 1 });
  });

  it('names the nearest city when the centre is in none of them by name', async () => {
    await city('Thane', north(20));
    // Saved with a name and no city, so the name is the city.
    await LocationModel.updateOne({ _id: await city('Navi Mumbai', north(3)) }, { $set: { city: '' } });
    const scope = await areaScope({ ...ANDHERI, city: 'Kalyan' }, 5);
    expect(scope.city?.name).toBe('Navi Mumbai');
    await expect(countAreaUsers(scope)).resolves.toMatchObject({ users: 0, city_only_city: 'Navi Mumbai' });
  });

  it('places a city with no pin yet once, by its name', async () => {
    outside.env.mockImplementation(async (key) => (key === 'GOOGLE_MAP_API' ? 'maps-key' : ''));
    const fetched = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ json: async () => ({ status: 'OK', results: [{ geometry: { location: north(2) } }] }) } as Response);
    await city('Kurla', null);
    await expect(areaScope({ ...ANDHERI, city: 'Kurla' }, 5)).resolves.toMatchObject({ city: { name: 'Kurla' } });
    await areaScope({ ...ANDHERI, city: 'Kurla' }, 5);
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe('the twelve steps', () => {
  it('rises to the top when the targets are met, on every counted zone at once', async () => {
    await zoneWorld();
    const anchor = await barn();
    // 100 members are asked for and 4 are there, so the weakest of the three holds it at the bottom.
    await expect(find(anchor)).resolves.toMatchObject({ area: { level: 1, target_hosts: 3, target_venues: 3, target_users: 100 } });
    await strategicMapService.saveSettings(viewer(), { ...SETTINGS, target_hosts: 1, target_venues: 2, target_users: 4 });
    await expect(StrategicMapModel.findOne({ anchor_id: anchor }).lean()).resolves.toMatchObject({ area: { level: 12 } });
    await expect(strategicMapService.map(viewer(), anchor)).resolves.toMatchObject({ area: { level: 12, target_users: 4 } });
    // Half of the members asked for is half of the way up.
    await strategicMapService.saveSettings(viewer(), { ...SETTINGS, target_users: 8 });
    await expect(strategicMapService.map(viewer(), anchor)).resolves.toMatchObject({ area: { level: 6, target_hosts: 1, target_venues: 2, target_users: 8 } });
  });

  it('keeps the saved targets when an older client leaves them out', async () => {
    await strategicMapService.saveSettings(viewer(), { ...SETTINGS, target_hosts: 5, target_venues: 6, target_users: 70 });
    await expect(strategicMapService.saveSettings(viewer(), SETTINGS)).resolves.toMatchObject({ target_hosts: 5, target_venues: 6, target_users: 70 });
  });

  it('reads settings saved before the benchmark as the starting targets', async () => {
    await strategicMapService.settings();
    await StrategicMapSettingsModel.collection.updateMany({}, { $unset: { target_hosts: '', target_venues: '', target_users: '' } });
    await expect(strategicMapService.settings()).resolves.toMatchObject({ target_hosts: 3, target_venues: 3, target_users: 100 });
  });

  it.each([0, 100_001, 1.5])('refuses a target of %s', async (value) => {
    await expect(strategicMapService.saveSettings(viewer(), { ...SETTINGS, target_users: value })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('shows the level and the user count of each counted record on the anchors table', async () => {
    const { taproom, lounge } = await zoneWorld();
    await find(taproom);
    const table = await strategicMapService.anchors(viewer(), 'VENUE', { sort_by: 'level', sort_dir: 'desc', page_size: 50 });
    const row = (name: string) => table.rows.find((one) => one.record.name === name);
    expect(row('Doolally Taproom')).toMatchObject({ level: 1, users: 4 });
    expect(row('Sea Lounge')).toMatchObject({ level: null, users: null });
    expect(table.rows[0].record.name).toBe('Doolally Taproom');
    const filtered = await strategicMapService.anchors(viewer(), 'VENUE', { filters: [{ field: 'users', op: 'gte', value: '1' }] });
    expect(filtered.rows.map((one) => one.record.name)).toEqual(['Doolally Taproom']);
    await expect(strategicMapService.map(viewer(), lounge)).resolves.toMatchObject({ area: null });
  });
});

describe('the members behind the count', () => {
  const namesOf = (page: { rows: Array<{ name: string }> }) => page.rows.map((row) => row.name);

  async function counted() {
    await zoneWorld();
    const anchor = await barn();
    await find(anchor);
    await StrategicAuditModel.deleteMany({});
    return anchor;
  }

  it('lists each with why they count, the most bookings first, and no contact details', async () => {
    const anchor = await counted();
    const page = await strategicMapService.areaUsers(viewer(), anchor, null);
    expect(page).toMatchObject({ total: 4, page: 1 });
    expect(page.rows[0]).toEqual({
      id: expect.any(String),
      name: 'Bina Shah',
      username: 'bina',
      city: '',
      area: '',
      booked: true,
      selected: false,
      bookings: 2,
      last_booked_at: '2026-12-05T10:00:00.000Z',
    });
    expect(page.rows.find((row) => row.name === 'Chirag Shah')).toMatchObject({ city: CITY, area: 'Andheri West', booked: false, selected: true, bookings: 0, last_booked_at: null });
    expect(page.rows.find((row) => row.name === 'Deepa Shah')).toMatchObject({ booked: true, selected: true, bookings: 1 });
  });

  it('records who read the names', async () => {
    const anchor = await counted();
    await strategicMapService.areaUsers(viewer(), anchor, null);
    await expect(StrategicAuditModel.find().lean()).resolves.toEqual([expect.objectContaining({ action: 'VIEW_AREA_USERS', entity_id: anchor, detail: '4 members within 5 km' })]);
  });

  it('searches, sorts, filters and pages them', async () => {
    const anchor = await counted();
    const ask = (query: Parameters<typeof strategicMapService.areaUsers>[2]) => strategicMapService.areaUsers(viewer(), anchor, query);
    await expect(ask({ search: 'chi' }).then(namesOf)).resolves.toEqual(['Chirag Shah']);
    await expect(ask({ sort_by: 'name', sort_dir: 'desc' }).then(namesOf)).resolves.toEqual(['Kiran Shah', 'Deepa Shah', 'Chirag Shah', 'Bina Shah']);
    await expect(ask({ sort_by: 'name', sort_dir: 'asc', filters: [{ field: 'booked', op: 'is_false' }] }).then(namesOf)).resolves.toEqual(['Chirag Shah']);
    await expect(ask({ sort_by: 'name', sort_dir: 'asc', filters: [{ field: 'selected', op: 'is_true' }] }).then(namesOf)).resolves.toEqual(['Chirag Shah', 'Deepa Shah']);
    await expect(ask({ sort_by: 'name', sort_dir: 'asc', page: 2, page_size: 3 })).resolves.toMatchObject({ total: 4, page: 2, rows: [expect.objectContaining({ name: 'Kiran Shah' })] });
  });

  it('lists only those who booked where no area lies inside the radius', async () => {
    const taproom = new Types.ObjectId(await partnerVenue('Doolally Taproom', north(1)));
    await books(await member('Bina'), await pod('Paint and sip', { venue_id: taproom }));
    const anchor = await barn();
    await find(anchor);
    await expect(strategicMapService.areaUsers(viewer(), anchor, null)).resolves.toMatchObject({ total: 1, rows: [expect.objectContaining({ name: 'Bina Shah', booked: true, selected: false })] });
  });

  it('is refused for a record whose list was never made', async () => {
    const anchor = await barn();
    await expect(strategicMapService.areaUsers(viewer(), anchor, null)).rejects.toMatchObject({ extensions: { code: expect.any(String) } });
    await expect(StrategicAuditModel.countDocuments({ action: 'VIEW_AREA_USERS' })).resolves.toBe(0);
  });
});
