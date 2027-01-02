import { Types } from 'mongoose';
import { gql } from 'graphql-request';
import { startTestServer, signToken, type TestServer } from '@test/harness';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { TicketModel, type TicketStatus } from '@modules/pods/ticket/ticket.model';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { ATTENDING_LEAD_MS, myLiveRoles } from '../../liveRoles.service';

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR);
const oid = () => new Types.ObjectId();

const CONTACT = 'user_id name photo_url phone';
const FIELDS = `pod_id title image_url venue_name space_name starts_at ends_at guest_count attended_count guest_names
  host { ${CONTACT} } venue { ${CONTACT} } club_admin { ${CONTACT} }`;
const LIVE = gql`
  query { myLiveRoles { hosting { ${FIELDS} } venue { ${FIELDS} } club_admin { ${FIELDS} } attending { ${FIELDS} } } }
`;

/** Written straight to the collection: a user as stored, without the sign-up rules this suite is not about. */
async function user(first: string, number = '', extra: Record<string, unknown> = {}) {
  const _id = oid();
  await UserModel.collection.insertOne({
    _id,
    auth: { email: `${String(_id)}@duncit.test`, ...(number ? { phone: { extension: '+91', number } } : {}) },
    profile: { first_name: first, last_name: '', ...extra },
  });
  return _id;
}

const venue = (owner: Types.ObjectId, extra: Record<string, unknown> = {}) => {
  const _id = oid();
  return VenueModel.collection
    .insertOne({ _id, owner_user_id: owner, venue_name: 'The Hall', cover_image_url: 'https://img/venue.jpg', ...extra })
    .then(() => _id);
};

const club = (admins: Types.ObjectId[]) => {
  const _id = oid();
  return ClubModel.collection
    .insertOne({ _id, club_id: String(_id), club_name: 'Club', admin_user_ids: admins })
    .then(() => _id);
};

const pod = (over: Record<string, unknown>) => {
  const _id = oid();
  return PodModel.collection
    .insertOne({
      _id,
      pod_id: String(_id),
      pod_title: 'Pod',
      pod_hosts_id: [],
      club_id: oid(),
      pod_date_time: at(-1),
      pod_end_date_time: at(2),
      is_active: true,
      completed_at: null,
      deleted_at: null,
      ...over,
    })
    .then(() => _id);
};

async function booking(podId: Types.ObjectId, userId: Types.ObjectId, status: TicketStatus = 'VALID', extra: Record<string, unknown> = {}) {
  const membershipId = oid();
  await PodMemberModel.collection.insertOne({
    _id: membershipId,
    pod_id: podId,
    user_id: userId,
    status: 'JOINED',
    seats: 1,
    companions: [],
    joined_at: new Date(),
    ...extra,
  });
  await TicketModel.create({
    ticket_code: `T-${String(membershipId)}`,
    membership_id: membershipId,
    pod_id: podId,
    user_id: userId,
    status,
    qr_token: 'signed.ticket.token',
  });
  return membershipId;
}

async function world() {
  const host = await user('Hema', '9000000001', { profile_photo: 'https://img/host.jpg' });
  const owner = await user('Omar', '9000000002');
  const silentAdmin = await user('Sid');
  const admin = await user('Asha', '9000000003');
  const guest = await user('Gita', '9000000004');
  const late = await user('Lalit', '9000000005');
  const venueId = await venue(owner, { owner_phone: '+91 5220000000' });
  const slotId = oid();
  await VenueSlotModel.collection.insertOne({ _id: slotId, venue_id: venueId, owner_user_id: owner, space_label: 'Terrace' });
  const clubId = await club([silentAdmin, admin]);
  const podId = await pod({
    pod_title: 'Jam',
    pod_hosts_id: [host],
    venue_id: venueId,
    venue_slot_id: slotId,
    venue_approval_status: 'APPROVED',
    club_id: clubId,
    pod_images_and_videos: [{ type: 'IMAGE', url: 'https://img/pod.jpg' }],
  });
  await booking(podId, guest, 'CHECKED_IN', { seats: 2, companions: [{ name: 'Gopal', phone_number: '9000000006' }] });
  await booking(podId, late);
  return { host, owner, admin, silentAdmin, guest, late, venueId, clubId, podId };
}

const token = (id: Types.ObjectId) => signToken({ id: String(id), roles: ['USER'] });

let server: TestServer;
beforeAll(async () => {
  server = await startTestServer();
});
afterAll(async () => {
  await server.stop();
});

const live = async (id: Types.ObjectId) => (await server.client(token(id)).request<any>(LIVE)).myLiveRoles;

describe('myLiveRoles', () => {
  it('refuses a visitor who is not signed in', async () => {
    await expect(server.client().request(LIVE)).rejects.toThrow(/Not authenticated/);
  });

  it('gives a host their pod with the counts, the guest names and who to call', async () => {
    const { host, owner, admin, podId } = await world();
    const roles = await live(host);

    expect(roles.venue).toEqual([]);
    expect(roles.club_admin).toEqual([]);
    expect(roles.attending).toEqual([]);
    expect(roles.hosting).toHaveLength(1);
    expect(roles.hosting[0]).toMatchObject({
      pod_id: String(podId),
      title: 'Jam',
      image_url: 'https://img/pod.jpg',
      venue_name: 'The Hall',
      space_name: 'Terrace',
      guest_count: 3,
      attended_count: 2,
      guest_names: ['Gita', 'Gopal', 'Lalit'],
      host: { user_id: String(host), name: 'Hema', photo_url: 'https://img/host.jpg', phone: '+91 9000000001' },
      venue: { user_id: String(owner), name: 'The Hall', photo_url: 'https://img/venue.jpg', phone: '+91 5220000000' },
      // The first admin with a number, not the first on the list.
      club_admin: { user_id: String(admin), name: 'Asha', photo_url: null, phone: '+91 9000000003' },
    });
  });

  it('puts the pod on the venue owner’s and the club admin’s own lists only', async () => {
    const { owner, admin, podId } = await world();

    const asOwner = await live(owner);
    expect(asOwner.venue.map((p: any) => p.pod_id)).toEqual([String(podId)]);
    expect([asOwner.hosting, asOwner.club_admin, asOwner.attending]).toEqual([[], [], []]);
    expect(asOwner.venue[0].host.phone).toBe('+91 9000000001');

    const asAdmin = await live(admin);
    expect(asAdmin.club_admin.map((p: any) => p.pod_id)).toEqual([String(podId)]);
    expect([asAdmin.hosting, asAdmin.venue, asAdmin.attending]).toEqual([[], [], []]);
    expect(asAdmin.club_admin[0].venue.phone).toBe('+91 5220000000');
  });

  it('gives a plain attendee their pod without any number, guest name or club admin', async () => {
    const { late, podId } = await world();
    const roles = await live(late);

    expect([roles.hosting, roles.venue, roles.club_admin]).toEqual([[], [], []]);
    expect(roles.attending).toHaveLength(1);
    expect(roles.attending[0]).toMatchObject({
      pod_id: String(podId),
      guest_count: 3,
      attended_count: 2,
      guest_names: [],
      host: { name: 'Hema', phone: null },
      venue: { user_id: null, name: 'The Hall', phone: null },
      club_admin: null,
    });
  });

  it('shows nothing to somebody with no part in any pod', async () => {
    await world();
    const stranger = await user('Nia');
    expect(await live(stranger)).toEqual({ hosting: [], venue: [], club_admin: [], attending: [] });
  });

  it('keeps numbers off the attending card even for a host who also holds a ticket', async () => {
    const { host, podId } = await world();
    await booking(podId, host);
    const roles = await live(host);
    expect(roles.hosting[0].venue.phone).toBe('+91 5220000000');
    expect(roles.attending[0].venue.phone).toBeNull();
    expect(roles.attending[0].guest_names).toEqual([]);
  });

  it('shows a ticket from 5 hours before the start, and the other parts only once it starts', async () => {
    const host = await user('Hema');
    const guest = await user('Gita');
    const soon = await pod({ pod_title: 'Soon', pod_hosts_id: [host], pod_date_time: at(4), pod_end_date_time: null });
    const tomorrow = await pod({ pod_title: 'Tomorrow', pod_hosts_id: [host], pod_date_time: at(30), pod_end_date_time: at(32) });
    await booking(soon, guest);
    await booking(tomorrow, guest);

    const asGuest = await live(guest);
    expect(asGuest.attending.map((p: any) => p.title)).toEqual(['Soon']);
    expect(asGuest.attending[0].ends_at).toBeNull();
    expect((await live(host)).hosting).toEqual([]);
    expect(ATTENDING_LEAD_MS).toBe(5 * HOUR);
  });

  it('drops a pod that ended, was completed, was cancelled or never went live', async () => {
    const host = await user('Hema');
    const guest = await user('Gita');
    const dead = await Promise.all([
      pod({ pod_hosts_id: [host], pod_date_time: at(-6), pod_end_date_time: at(-1) }),
      // No end recorded: over 4 hours after the start.
      pod({ pod_hosts_id: [host], pod_date_time: at(-5), pod_end_date_time: null }),
      pod({ pod_hosts_id: [host], completed_at: new Date() }),
      pod({ pod_hosts_id: [host], deleted_at: new Date() }),
      pod({ pod_hosts_id: [host], is_active: false }),
    ]);
    for (const podId of dead) await booking(podId, guest);

    expect((await live(host)).hosting).toEqual([]);
    expect((await live(guest)).attending).toEqual([]);
  });

  it('keeps an unapproved booking off the venue’s list', async () => {
    const owner = await user('Omar');
    const venueId = await venue(owner);
    await pod({ venue_id: venueId, venue_approval_status: 'PENDING' });
    expect((await live(owner)).venue).toEqual([]);
  });

  it('shows no attending card for a cancelled ticket or a spot being backed out', async () => {
    const guest = await user('Gita');
    await booking(await pod({}), guest, 'CANCELLED');
    await booking(await pod({}), guest, 'VALID', { status: 'BACKOUT_IN_PROCESS' });
    await booking(await pod({}), guest, 'VALID', { status: 'BACKED_OUT' });
    expect((await live(guest)).attending).toEqual([]);
  });

  it('falls back for missing names, numbers, pictures and places', async () => {
    // A venue with no business number falls back to its owner's account.
    const owner = await user('', '9000000007');
    const venueId = await venue(owner, { venue_name: 'Loft', cover_image_url: '' });
    const host = await user('');
    const admin = await user('');
    const guest = await user('');
    const clubId = await club([admin]);
    const podId = await pod({ pod_hosts_id: [host], venue_id: venueId, venue_approval_status: 'APPROVED', club_id: clubId });
    await booking(podId, guest, 'VALID', { seats: undefined, companions: undefined });

    const [summary] = (await live(owner)).venue;
    expect(summary).toMatchObject({
      image_url: null,
      space_name: null,
      guest_count: 1,
      attended_count: 0,
      guest_names: ['Guest'],
      host: { name: 'Host', phone: null },
      venue: { name: 'Loft', photo_url: null, phone: '+91 9000000007' },
      club_admin: { name: 'Club admin', phone: null },
    });
  });

  it('answers with empty contacts when the pod has no venue, host or club admin', async () => {
    const guest = await user('Gita');
    await booking(await pod({ pod_end_date_time: null }), guest);
    const ownerless = await venue(oid(), {});
    await VenueModel.collection.updateOne({ _id: ownerless }, { $unset: { owner_user_id: '' } });
    await booking(await pod({ venue_id: ownerless }), guest);

    const roles = await myLiveRoles(String(guest));
    expect(roles.attending[0]).toMatchObject({ venue_name: null, host: null, venue: null, club_admin: null });
    expect(roles.attending[1].venue).toMatchObject({ user_id: null, name: 'The Hall' });
  });

  it('copes with records missing their lists, a removed club admin and a number with no country code', async () => {
    const owner = await user('Omar');
    await UserModel.collection.updateOne({ _id: owner }, { $set: { 'auth.phone': { number: '9000000008' } } });
    const venueId = await venue(owner);
    const atVenue = { venue_id: venueId, venue_approval_status: 'APPROVED' };
    // A club with no admin list, on a pod with no host list and nobody booked.
    const bare = oid();
    await ClubModel.collection.insertOne({ _id: bare, club_id: String(bare), club_name: 'Bare' });
    const first = await pod({ ...atVenue, club_id: bare, pod_date_time: at(-2) });
    await PodModel.collection.updateOne({ _id: first }, { $unset: { pod_hosts_id: '' } });
    // A club whose only admin's account is gone.
    await pod({ ...atVenue, club_id: await club([oid()]) });

    const roles = await myLiveRoles(String(owner));

    expect(roles.venue).toHaveLength(2);
    expect(roles.venue[0]).toMatchObject({ guest_count: 0, guest_names: [], host: null, club_admin: null });
    expect(roles.venue[0].venue?.phone).toBe('9000000008');
    expect(roles.venue[1].club_admin).toBeNull();
  });
});

describe('the ticket on screen', () => {
  it('draws the holder’s own QR as a picture', async () => {
    const guest = await user('Gita');
    const podId = await pod({});
    await booking(podId, guest);
    const result = await server.client(token(guest)).request<any>(
      gql`query ($id: ID!) { myEventTicketForPod(pod_doc_id: $id) { status qr_token_image } }`,
      { id: String(podId) }
    );
    expect(result.myEventTicketForPod.status).toBe('VALID');
    expect(result.myEventTicketForPod.qr_token_image).toMatch(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/);
  });
});
