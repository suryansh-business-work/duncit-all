import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { WaConnectionModel, WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { ClubWaSettingsModel } from '../../clubWa.model';

/**
 * Rows for the club WhatsApp suites, written straight to their collections so
 * a test sets only what it is about. Times are fixed so a batching window can
 * be stepped through exactly.
 */

export const T0 = new Date('2026-12-02T10:00:00.000Z');
export const minutes = (n: number, from = T0) => new Date(from.getTime() + n * 60_000);

export const ACCOUNT = { key: 'default', phone: '919800000001', session_id: 'duncit-crm' };
export const GROUP_JID = '120363000000000001@g.us';

export async function user(first: string, last = '', display?: string) {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, profile: { first_name: first, last_name: last }, metadata: display ? { attendee_name_display: display } : {} });
  return _id;
}

export async function club(over: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await ClubModel.collection.insertOne({ _id, club_id: `club-${String(_id).slice(-6)}`, club_name: 'Lucknow Sketchers', admin_user_ids: [], is_active: true, ...over });
  return _id;
}

export async function venue(name = 'Cafe Arabica') {
  const _id = new Types.ObjectId();
  await VenueModel.collection.insertOne({ _id, venue_name: name, address_line1: 'Hazratganj', city: 'Lucknow' });
  return _id;
}

export async function pod(clubId: Types.ObjectId, over: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await PodModel.collection.insertOne({
    _id,
    pod_id: `pod-${String(_id).slice(-6)}`,
    pod_title: 'Sunday Sketch Walk',
    club_id: clubId,
    pod_date_time: new Date('2026-12-07T04:30:00.000Z'),
    pod_end_date_time: new Date('2026-12-07T06:30:00.000Z'),
    no_of_spots: 10,
    pod_attendees: [],
    extra_seats: 0,
    pod_type: 'FREE',
    pod_amount: 0,
    pod_hosts_id: [],
    pod_images_and_videos: [{ url: 'https://ik.imagekit.io/duncit/banner.jpg', type: 'IMAGE' }],
    deleted_at: null,
    is_hidden: false,
    ...over,
  });
  return _id;
}

/** A booking, and the person in the pod's attendee list the way the app keeps it. */
export async function booking(podId: Types.ObjectId, userId: Types.ObjectId, over: Record<string, unknown> = {}, at = T0) {
  const _id = new Types.ObjectId();
  await PodMemberModel.collection.insertOne({ _id, pod_id: podId, user_id: userId, status: 'JOINED', seats: 1, source: 'FREE', refund_status: 'NONE', joined_at: at, created_at: at, updated_at: at, ...over });
  if ((over.status ?? 'JOINED') === 'JOINED') await PodModel.collection.updateOne({ _id: podId }, { $push: { pod_attendees: userId } as never });
  return _id;
}

export async function linkedAccount(status = 'CONNECTED') {
  await WaConnectionModel.collection.insertOne({ key: ACCOUNT.key, phone: ACCOUNT.phone, session_id: ACCOUNT.session_id, status, base_url: '', api_key: '' });
}

export async function group(over: Record<string, unknown> = {}) {
  await WaGroupModel.collection.insertOne({
    connection_key: 'default',
    group_jid: GROUP_JID,
    name: 'Sketchers Lucknow',
    community_jid: '120363000000000099@g.us',
    is_announce: false,
    accounts: [{ phone: ACCOUNT.phone, is_admin: true }],
    members_count: 40,
    ...over,
  });
}

/** A club with automation on and one group, the way a saved form leaves it. */
export async function automatedClub(over: Record<string, unknown> = {}, destinationOver: Record<string, unknown> = {}) {
  const clubId = await club();
  const destinationId = new Types.ObjectId();
  await ClubWaSettingsModel.collection.insertOne({
    club_id: clubId,
    enabled: true,
    paused: false,
    group_provider: 'OPENWA',
    individual_provider: 'AISENSY',
    destinations: [
      { _id: destinationId, account_key: ACCOUNT.key, account_phone: ACCOUNT.phone, session_id: ACCOUNT.session_id, group_jid: GROUP_JID, community_jid: '', group_name: 'Sketchers Lucknow', primary: true, enabled: true, batch_minutes: 5, min_interval_minutes: 10, ...destinationOver },
    ],
    triggers: { MEMBER_JOINED: true, FREE_BOOKING_CONFIRMED: true, PAID_BOOKING_CONFIRMED: true, POD_PUBLISHED: false, POD_SOLD_OUT: false, ATTENDEE_BACKOUT: true, REFUND_PROCESSED: false, POD_CANCELLED: true, POD_RESCHEDULED: false, POD_REMINDER: false },
    announcement_template: '',
    welcome_template: '',
    ...over,
  });
  return { clubId, destinationId };
}
