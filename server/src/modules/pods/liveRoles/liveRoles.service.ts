import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { liveOrStartingBy } from '@modules/pods/pod/pod.lifecycle';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { CANCELLED_SPOT_STATUSES } from '@modules/pods/ticket/ticket.service';
import { CONTACT_FIELDS, nameOf } from '@modules/pods/podHelp/podHelp.service';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { clubAdminService } from '@modules/clubs/clubAdmin/clubAdmin.service';
import { firstImageUrl } from '@utils/media';
import { phoneLine } from '@utils/phone';

/**
 * What is live for one person right now: the pods they host, the pods at their
 * venues, the pods of the clubs they administer, and the pods they hold a
 * ticket for. Every collection is read once for all pods together.
 *
 * Privacy: phone numbers and guest names go only into the host, venue and club
 * admin lists, which a pod enters only when the caller holds that part on it.
 * The attending list carries neither.
 */

/** A ticket holder's card appears this long before the start. */
export const ATTENDING_LEAD_MS = 5 * 60 * 60 * 1000;

const POD_FIELDS =
  'pod_title pod_date_time pod_end_date_time pod_hosts_id venue_id venue_slot_id venue_approval_status club_id pod_images_and_videos';

export interface LiveContact {
  user_id: string | null;
  name: string;
  photo_url: string | null;
  phone: string | null;
}

export interface LivePodSummary {
  pod_id: string;
  title: string;
  image_url: string | null;
  venue_name: string | null;
  space_name: string | null;
  starts_at: string;
  ends_at: string | null;
  guest_count: number;
  attended_count: number;
  guest_names: string[];
  host: LiveContact | null;
  venue: LiveContact | null;
  club_admin: LiveContact | null;
}

export interface MyLiveRoles {
  hosting: LivePodSummary[];
  venue: LivePodSummary[];
  club_admin: LivePodSummary[];
  attending: LivePodSummary[];
}

type Id = Types.ObjectId;

/* The fields each lean read below selects, and nothing else of the document. */
interface PodRow {
  _id: Id;
  pod_title: string;
  pod_date_time: Date;
  pod_end_date_time?: Date | null;
  pod_hosts_id?: Id[];
  venue_id?: Id | null;
  venue_slot_id?: Id | null;
  venue_approval_status?: string;
  club_id?: Id | null;
  pod_images_and_videos?: { url?: string; type?: string }[];
}
interface BookingRow {
  _id: Id;
  pod_id: Id;
  user_id: Id;
  seats?: number;
  companions?: { name: string }[];
}
interface VenueRow {
  _id: Id;
  venue_name: string;
  owner_user_id?: Id | null;
  owner_phone?: string | null;
  cover_image_url?: string | null;
}
interface SlotRow {
  _id: Id;
  space_label?: string | null;
}
interface ClubRow {
  _id: Id;
  admin_user_ids?: Id[];
}
interface UserRow {
  _id: Id;
  auth?: { phone?: { extension?: string | null; number?: string | null } | null } | null;
  profile?: { first_name?: string | null; last_name?: string | null; profile_photo?: string | null } | null;
}

const byId = <T extends { _id: Id }>(docs: T[]) => new Map<string, T>(docs.map((doc) => [String(doc._id), doc]));
const ids = (values: unknown[]) => [...new Set(values.filter(Boolean).map(String))];

/** What makes a pod the caller's: their venues, their clubs and their tickets. */
async function partsOf(userId: string) {
  const id = new Types.ObjectId(userId);
  const [venues, clubIds, tickets] = await Promise.all([
    VenueModel.find({ owner_user_id: id }).select('_id').lean(),
    clubAdminService.adminClubIds(userId),
    TicketModel.find({ user_id: id, status: { $in: ['VALID', 'CHECKED_IN'] } })
      .select('pod_id membership_id')
      .lean(),
  ]);
  // A ticket stays VALID while its holder is backing out; the booking says so.
  const gone = await PodMemberModel.find({
    _id: { $in: tickets.map((ticket) => ticket.membership_id) },
    status: { $in: [...CANCELLED_SPOT_STATUSES] },
  })
    .select('_id')
    .lean();
  const goneIds = new Set(gone.map((membership) => String(membership._id)));
  return {
    id,
    venueIds: new Set(venues.map((venue) => String(venue._id))),
    clubIds: new Set(clubIds),
    ticketPodIds: new Set(
      tickets.filter((ticket) => !goneIds.has(String(ticket.membership_id))).map((ticket) => String(ticket.pod_id))
    ),
  };
}

type Parts = Awaited<ReturnType<typeof partsOf>>;

/** Every pod that belongs on one of the four lists, in start order. */
const podsFor = (parts: Parts, now: Date) =>
  PodModel.find({
    is_active: true,
    ...liveOrStartingBy(new Date(now.getTime() + ATTENDING_LEAD_MS), now),
    $or: [
      { pod_hosts_id: parts.id },
      { venue_id: { $in: [...parts.venueIds] }, venue_approval_status: 'APPROVED' },
      { club_id: { $in: [...parts.clubIds] } },
      { _id: { $in: [...parts.ticketPodIds] } },
    ],
  })
    .select(POD_FIELDS)
    .sort({ pod_date_time: 1 })
    .lean<PodRow[]>();

/** The lists one pod goes on. The three staff lists need the pod to have started. */
function listsFor(pod: PodRow, parts: Parts, now: Date): (keyof MyLiveRoles)[] {
  const live = pod.pod_date_time.getTime() <= now.getTime();
  const lists: (keyof MyLiveRoles)[] = [];
  if (live && ids(pod.pod_hosts_id ?? []).includes(String(parts.id))) lists.push('hosting');
  if (live && pod.venue_approval_status === 'APPROVED' && parts.venueIds.has(String(pod.venue_id))) lists.push('venue');
  if (live && parts.clubIds.has(String(pod.club_id))) lists.push('club_admin');
  if (parts.ticketPodIds.has(String(pod._id))) lists.push('attending');
  return lists;
}

/** Everything the summaries name, each collection read once. */
async function lookups(pods: PodRow[], staffPodIds: Set<string>) {
  const podIds = pods.map((pod) => pod._id);
  const [memberships, checkedIn, venues, slots, clubs] = await Promise.all([
    PodMemberModel.find({ pod_id: { $in: podIds }, status: { $in: ['JOINED', 'BACKOUT_IN_PROCESS'] } })
      .select('pod_id user_id seats companions')
      .sort({ joined_at: 1 })
      .lean<BookingRow[]>(),
    TicketModel.find({ pod_id: { $in: podIds }, status: 'CHECKED_IN' }).select('membership_id').lean(),
    VenueModel.find({ _id: { $in: ids(pods.map((pod) => pod.venue_id)) } })
      .select('venue_name owner_user_id owner_phone cover_image_url')
      .lean<VenueRow[]>(),
    VenueSlotModel.find({ _id: { $in: ids(pods.map((pod) => pod.venue_slot_id)) } })
      .select('space_label')
      .lean<SlotRow[]>(),
    ClubModel.find({ _id: { $in: ids(pods.map((pod) => pod.club_id)) } })
      .select('admin_user_ids')
      .lean<ClubRow[]>(),
  ]);
  const userIds = ids([
    ...pods.map((pod) => pod.pod_hosts_id?.[0]),
    ...venues.map((venue) => venue.owner_user_id),
    ...clubs.flatMap((club) => club.admin_user_ids ?? []),
    ...memberships.filter((m) => staffPodIds.has(String(m.pod_id))).map((m) => m.user_id),
  ]);
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select(`${CONTACT_FIELDS} profile.profile_photo`)
    .lean<UserRow[]>();
  const bookings = new Map<string, BookingRow[]>();
  for (const membership of memberships) {
    const key = String(membership.pod_id);
    bookings.set(key, [...(bookings.get(key) ?? []), membership]);
  }
  return {
    bookings,
    present: new Set(checkedIn.map((ticket) => String(ticket.membership_id))),
    venues: byId(venues),
    slots: byId(slots),
    clubs: byId(clubs),
    users: byId(users),
  };
}

type Lookups = Awaited<ReturnType<typeof lookups>>;

const accountPhone = (user: UserRow | undefined) => phoneLine(user?.auth?.phone?.extension, user?.auth?.phone?.number);

const personContact = (user: UserRow | undefined, fallback: string): LiveContact | null =>
  user
    ? {
        user_id: String(user._id),
        name: nameOf(user) || fallback,
        photo_url: user.profile?.profile_photo || null,
        phone: accountPhone(user) || null,
      }
    : null;

/** The venue's own business number, else its owner's account number. */
function venueContact(venue: VenueRow | undefined, users: Lookups['users']): LiveContact | null {
  if (!venue) return null;
  const ownerId = venue.owner_user_id ? String(venue.owner_user_id) : null;
  return {
    user_id: ownerId,
    name: venue.venue_name,
    photo_url: venue.cover_image_url || null,
    phone: String(venue.owner_phone ?? '').trim() || accountPhone(users.get(ownerId ?? '')) || null,
  };
}

/** The first of the club's admins who can be phoned, else the first of them. */
function clubAdminContact(club: ClubRow | undefined, users: Lookups['users']): LiveContact | null {
  const admins = (club?.admin_user_ids ?? []).flatMap((id) => {
    const user = users.get(String(id));
    return user ? [user] : [];
  });
  return personContact(admins.find((admin) => accountPhone(admin)) ?? admins[0], 'Club admin');
}

/** One pod as a host, venue or club admin reads it. */
function staffSummary(pod: PodRow, data: Lookups): LivePodSummary {
  const bookings = data.bookings.get(String(pod._id)) ?? [];
  const venue = data.venues.get(String(pod.venue_id));
  const seats = (rows: BookingRow[]) => rows.reduce((sum, row) => sum + (row.seats ?? 1), 0);
  return {
    pod_id: String(pod._id),
    title: pod.pod_title,
    image_url: firstImageUrl(pod.pod_images_and_videos) || null,
    venue_name: venue?.venue_name ?? null,
    space_name: data.slots.get(String(pod.venue_slot_id))?.space_label || null,
    starts_at: pod.pod_date_time.toISOString(),
    ends_at: pod.pod_end_date_time?.toISOString() ?? null,
    guest_count: seats(bookings),
    attended_count: seats(bookings.filter((row) => data.present.has(String(row._id)))),
    guest_names: bookings.flatMap((row) => [
      nameOf(data.users.get(String(row.user_id))) || 'Guest',
      ...(row.companions ?? []).map((companion) => companion.name),
    ]),
    host: personContact(data.users.get(String(pod.pod_hosts_id?.[0])), 'Host'),
    venue: venueContact(venue, data.users),
    club_admin: clubAdminContact(data.clubs.get(String(pod.club_id)), data.users),
  };
}

/** The same pod as its ticket holder reads it: no numbers, no guest list. */
function guestSummary(summary: LivePodSummary): LivePodSummary {
  const { host, venue } = summary;
  return {
    ...summary,
    guest_names: [],
    host: host && { ...host, phone: null },
    venue: venue && { ...venue, user_id: null, phone: null },
    club_admin: null,
  };
}

export async function myLiveRoles(userId: string, now: Date = new Date()): Promise<MyLiveRoles> {
  const roles: MyLiveRoles = { hosting: [], venue: [], club_admin: [], attending: [] };
  const parts = await partsOf(userId);
  const pods = (await podsFor(parts, now))
    .map((pod) => ({ pod, lists: listsFor(pod, parts, now) }))
    .filter((entry) => entry.lists.length > 0);
  if (pods.length === 0) return roles;

  const staff = new Set(
    pods.filter((entry) => entry.lists.some((list) => list !== 'attending')).map((entry) => String(entry.pod._id))
  );
  const data = await lookups(
    pods.map((entry) => entry.pod),
    staff
  );
  for (const { pod, lists } of pods) {
    const summary = staffSummary(pod, data);
    for (const list of lists) roles[list].push(list === 'attending' ? guestSummary(summary) : summary);
  }
  return roles;
}
