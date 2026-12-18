import { categoryNames, duncitHistory, historyKeyOf, loadPartners, onboardedIds, partnerContacts, partnerVersions } from '../../strategic.partners';
import { AREA, CENTRE, CITY, HOME_ADDRESS, kmNorth, newId, seedCategory, seedCity, seedClub, seedHost, seedPod, seedUser, seedVenue } from '../fixtures.lower';

/** The onboarded side: approved hosts and venues, and the clubs that run a community, with what Duncit saw them do. */

const one = async (type: 'HOST' | 'VENUE' | 'COMMUNITY', id: string) => {
  const rows = await loadPartners(type, [id]);
  expect(rows).toHaveLength(1);
  return rows[0];
};

describe('hosts', () => {
  it('a private home address is never read: the record has no address, point or area at all', async () => {
    const { id, user_id } = await seedHost();
    const host = await one('HOST', id);
    expect(host).toMatchObject({ name: 'Ravi Verma', status: 'ONBOARDED', user_ids: [user_id], address: '', area: '', city: '', point: null });
    expect(JSON.stringify(host)).not.toContain('Private Lane');
    expect(JSON.stringify(await partnerContacts('HOST', host))).not.toContain(HOME_ADDRESS);
  });

  it('carries its categories once each, the levels apart and the names super to sub', async () => {
    const [superId, pottery, raku, glaze] = [newId(), newId(), newId(), newId()];
    const row = { super_category_id: superId, category_id: pottery, super_category_name: 'Arts', category_name: ' Pottery ' };
    const { id } = await seedHost({
      full_name: '  ',
      status: 'SUBMITTED',
      host_categories: [
        { ...row, sub_category_id: raku, sub_category_name: 'Raku' },
        { ...row, sub_category_id: glaze, sub_category_name: 'Glaze' },
      ],
    });
    expect(await one('HOST', id)).toMatchObject({
      name: 'Host',
      status: 'IN_PROGRESS',
      super_category_id: superId,
      category_ids: [pottery, raku, glaze],
      main_category_ids: [pottery],
      sub_category_ids: [raku, glaze],
      category_names: ['Arts', 'Pottery', 'Raku', 'Glaze'],
    });
  });

  it('reads a host saved before categories or a name existed', async () => {
    const { id } = await seedHost();
    const { HostModel } = await import('@modules/venues/host/host.model');
    await HostModel.collection.updateMany({}, { $unset: { host_categories: 1, full_name: 1 } });
    expect(await one('HOST', id)).toMatchObject({ name: 'Host', super_category_id: null, category_ids: [], category_names: [] });
  });
});

describe('venues', () => {
  it('has a public address, its own coordinates, its seats and what it charges', async () => {
    const id = await seedVenue({ capacity: 40, amenities: ['Parking'], pricing: { model: 'PER_HOUR', base_rate: 800, min_hours: 3 } });
    expect(await one('VENUE', id)).toMatchObject({
      name: 'Clay Barn',
      city: CITY,
      area: AREA,
      point: CENTRE,
      address: '12 Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh, 226010',
      capacity: 40,
      session_cost: 2400,
      price_per_person: null,
      amenities: ['Parking'],
      venue_type: 'Studio',
    });
  });

  it.each([
    ['per guest', { model: 'PER_PAX', base_rate: 250 }, null, 250],
    ['a flat charge, whatever the hours', { model: 'PER_DAY', base_rate: 5000, min_hours: 4 }, 5000, null],
    ['no price yet', { model: 'PER_HOUR', base_rate: 0 }, null, null],
    ['no pricing model', { model: null, base_rate: 900 }, null, null],
  ])('charging %s', async (_case, pricing, session_cost, price_per_person) => {
    const id = await seedVenue();
    const { VenueModel } = await import('@modules/venues/venue/venue.model');
    await VenueModel.collection.updateMany({}, { $set: { pricing } });
    expect(await one('VENUE', id)).toMatchObject({ session_cost, price_per_person });
  });

  it('charges one hour at least, and reads a venue saved with almost nothing', async () => {
    const id = await seedVenue();
    const { VenueModel } = await import('@modules/venues/venue/venue.model');
    await VenueModel.collection.updateMany({}, { $set: { pricing: { model: 'PER_HOUR', base_rate: 700 } } });
    expect((await one('VENUE', id)).session_cost).toBe(700);
    const keep = new Set(['_id', 'venue_name', 'owner_user_id', 'status', 'updated_at']);
    const stored = (await VenueModel.collection.findOne({})) ?? {};
    const unset = Object.fromEntries(
      Object.keys(stored)
        .filter((field) => !keep.has(field))
        .map((field) => [field, 1])
    );
    await VenueModel.collection.updateMany({}, { $unset: unset });
    expect(await one('VENUE', id)).toMatchObject({
      name: 'Clay Barn',
      city: '',
      area: '',
      point: null,
      address: '',
      state: '',
      postal_code: '',
      capacity: null,
      session_cost: null,
      amenities: [],
      venue_type: '',
      category_ids: [],
    });
  });
});

describe('communities', () => {
  it('is a club with the city it belongs to and its category names looked up', async () => {
    const [superId, category, admin] = [await seedCategory('Arts', 'SUPER'), await seedCategory('Pottery'), newId()];
    const id = await seedClub({
      location_id: await seedCity(),
      locality: AREA,
      super_category_id: superId,
      category_id: category,
      admin_user_ids: [admin, admin],
    });
    expect(await one('COMMUNITY', id)).toMatchObject({
      name: 'Lucknow Potters',
      status: 'ONBOARDED',
      user_ids: [admin],
      super_category_id: superId,
      category_ids: [category],
      category_names: ['Arts', 'Pottery'],
      city: CITY,
      area: AREA,
      state: 'Uttar Pradesh',
      point: null,
      address: '',
    });
  });

  it("falls back to the location's name, and to nothing when the club has no location", async () => {
    const named = await seedClub({ location_id: await seedCity({ city: '', location_name: 'Lucknow Cantt' }) });
    expect((await one('COMMUNITY', named)).city).toBe('Lucknow Cantt');
    const bare = await seedClub();
    const { ClubModel } = await import('@modules/clubs/club/club.model');
    await ClubModel.collection.updateMany({}, { $unset: { locality: 1, admin_user_ids: 1, location_id: 1 } });
    expect(await one('COMMUNITY', bare)).toMatchObject({ city: '', area: '', state: '', user_ids: [], super_category_id: null, category_names: [] });
  });
});

describe('who belongs in Strategic Onboarding', () => {
  it('lists partners still in onboarding, but counts as onboarded only the approved and active', async () => {
    const approved = await seedHost();
    const applied = await seedHost({ status: 'SUBMITTED' });
    await seedHost({ status: 'DRAFT' });
    await seedHost({ status: 'REJECTED' });
    await seedHost({ is_active: false });
    const listed = await partnerVersions('HOST');
    expect(listed.map((row) => row.id).sort()).toEqual([approved.id, applied.id].sort());
    expect(listed[0].updated_at).toBeInstanceOf(Date);
    expect(await onboardedIds('HOST')).toEqual([approved.id]);

    const venue = await seedVenue();
    const pending = await seedVenue({ status: 'SUBMITTED' });
    expect((await partnerVersions('VENUE')).map((row) => row.id).sort()).toEqual([venue, pending].sort());
    expect(await onboardedIds('VENUE')).toEqual([venue]);
  });

  it('counts a club as a community only while it runs a WhatsApp community or group of its own', async () => {
    const community = await seedClub();
    const group = await seedClub({ club_whats_app_community_link: '', club_whats_app_group_link: 'https://chat.whatsapp.com/group' });
    await seedClub({ club_whats_app_community_link: '' });
    await seedClub({ is_active: false });
    await seedClub({ is_hidden: true });
    expect((await partnerVersions('COMMUNITY')).map((row) => row.id).sort()).toEqual([community, group].sort());
    expect((await onboardedIds('COMMUNITY')).sort()).toEqual([community, group].sort());
  });

  it('answers nothing for ids that are not ids', async () => {
    expect(await loadPartners('HOST', ['nope'])).toEqual([]);
    expect(await categoryNames(['', 'nope'])).toEqual(new Map());
  });
});

describe('duncitHistory', () => {
  it("is a host's completed pods: how many, the average paid ticket, the largest crowd and the venue used most", async () => {
    const [host, cohost] = [newId(), newId()];
    const barn = await seedVenue({ ...kmNorth(1) });
    const loft = await seedVenue({ venue_name: 'Loft' });
    await seedPod({
      pod_hosts_id: [host, cohost],
      venue_id: barn,
      pod_attendees: [newId(), newId(), newId()],
      pod_date_time: new Date('2026-06-01T10:00:00Z'),
    });
    await seedPod({ pod_hosts_id: [host], venue_id: barn, pod_amount: 801, pod_date_time: new Date('2026-07-01T10:00:00Z') });
    await seedPod({
      pod_hosts_id: [host],
      venue_id: loft,
      pod_type: 'FREE',
      pod_amount: 0,
      pod_title: 'Open studio',
      pod_date_time: new Date('2026-08-01T10:00:00Z'),
    });
    // Neither a pod still to come nor a deleted one is history.
    await seedPod({ pod_hosts_id: [host], completed_at: null });
    await seedPod({ pod_hosts_id: [host], deleted_at: new Date() });

    const history = await duncitHistory('HOST', [host, 'nope']);
    expect([...history.keys()]).toEqual([host]);
    expect(history.get(host)).toMatchObject({ completed: 3, avg_ticket_price: 651, largest_audience: 3 });
    expect(history.get(host)?.recent.map(({ title, price, venue_name }) => [title, price, venue_name])).toEqual([
      ['Open studio', null, 'Loft'],
      ['Wheel throwing', 801, 'Clay Barn'],
      ['Wheel throwing', 500, 'Clay Barn'],
    ]);
    expect(history.get(host)?.top_venue).toEqual({
      name: 'Clay Barn',
      point: kmNorth(1),
      city: CITY,
      area: AREA,
      address: '12 Vibhuti Khand, Gomti Nagar, Lucknow, Uttar Pradesh, 226010',
      state: 'Uttar Pradesh',
      postal_code: '226010',
    });
  });

  it('names no venue when none of the pods had one with coordinates of its own', async () => {
    const club = newId();
    const unplaced = await seedVenue({ lat: null, lng: null });
    await seedPod({ club_id: club, venue_id: unplaced, pod_type: 'FREE', pod_amount: 0 });
    await seedPod({ club_id: club, venue_id: null, pod_type: 'FREE', pod_amount: 0 });
    const history = (await duncitHistory('COMMUNITY', [club])).get(club);
    expect(history).toMatchObject({ completed: 2, avg_ticket_price: null, largest_audience: null, top_venue: null });
    expect(history?.recent.map((event) => event.venue_id).sort()).toEqual([unplaced, null].sort());
  });

  it("is keyed by the host's account, and by the record itself for a venue or community", async () => {
    const venue = await seedVenue();
    await seedPod({ venue_id: venue });
    expect((await duncitHistory('VENUE', [historyKeyOf('VENUE', { id: venue, user_ids: ['u1'] })])).get(venue)?.completed).toBe(1);
    expect(historyKeyOf('HOST', { id: 'h1', user_ids: ['u1'] })).toBe('u1');
    expect(historyKeyOf('HOST', { id: 'h1', user_ids: [] })).toBe('');
    expect(await duncitHistory('HOST', [''])).toEqual(new Map());
  });
});

describe('partnerContacts', () => {
  it('gives what a host wrote at onboarding first, then their account with its verified WhatsApp', async () => {
    const user_id = await seedUser({
      auth: { email: 'asha@example.test', phone: { number: '9811100009', extension: '+91' } },
      communication: { whatsapp: { number: '9811100009', extension: '+91', verified_at: new Date() } },
    });
    const { id } = await seedHost({ user_id });
    expect(await partnerContacts('HOST', await one('HOST', id))).toEqual([
      { name: 'Ravi Verma', role: 'Host', phone: '9811100001', email: 'ravi@example.test', whatsapp: '', whatsapp_verified: false },
      { name: 'Asha Rao', role: 'Host', phone: '9811100009', email: 'asha@example.test', whatsapp: '9811100009', whatsapp_verified: true },
    ]);
  });

  it("gives a venue's owner, and only the accounts of a club's admins that still exist", async () => {
    const venue = await one('VENUE', await seedVenue({ owner_name: 'Meera', owner_phone: '9811100004', owner_email: 'meera@example.test' }));
    expect(await partnerContacts('VENUE', venue)).toEqual([
      { name: 'Meera', role: 'Venue owner', phone: '9811100004', email: 'meera@example.test', whatsapp: '', whatsapp_verified: false },
    ]);
    const admin = await seedUser({ auth: {}, profile: { first_name: 'Dev' } });
    const gone = await seedUser({ metadata: { deleted_at: new Date() } });
    const club = await one('COMMUNITY', await seedClub({ admin_user_ids: [admin, gone] }));
    expect(await partnerContacts('COMMUNITY', { ...club, user_ids: [...club.user_ids, 'nope'] })).toEqual([
      { name: 'Dev', role: 'Community admin', phone: '', email: '', whatsapp: '', whatsapp_verified: false },
    ]);
  });

  it('answers blank rows for a partner deleted a moment ago, and for an account with no profile', async () => {
    const host = await one('HOST', (await seedHost()).id);
    const blank = { name: '', phone: '', email: '', whatsapp: '', whatsapp_verified: false };
    expect(await partnerContacts('HOST', { ...host, id: newId() })).toEqual([{ ...blank, role: 'Host' }]);
    expect(await partnerContacts('VENUE', { ...host, id: newId() })).toEqual([{ ...blank, role: 'Venue owner' }]);
    const account = await seedUser();
    const { UserModel } = await import('@modules/access/user/user.model');
    await UserModel.collection.updateMany({}, { $unset: { profile: 1, auth: 1, communication: 1 } });
    expect(await partnerContacts('COMMUNITY', { ...host, user_ids: [account] })).toEqual([{ ...blank, role: 'Community admin' }]);
  });
});
