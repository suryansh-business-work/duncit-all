import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { UserModel } from '@modules/access/user/user.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { resolvePodPlace } from '@modules/pods/pod/pod.place';
import { podSeatsAvailable, podSeatsTaken, normalizeSeats } from '@modules/pods/pod/pod.seats';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { appDate, appTime } from '@utils/app-time';
import { trimTrailingSlash } from '@utils/url';
import type { AnnouncementData, AnnouncementPerson } from './clubWa.announce';
import { ATTENDEE_NAME_DISPLAYS, DEFAULT_NAME_DISPLAY, type AttendeeNameDisplay } from './clubWa.constants';

/**
 * What a club message says, read fresh from the database right before it goes
 * out: a list from a minute ago may already be wrong.
 *
 * Confirmed means a JOINED booking on a pod that is still on: a booking exists
 * only after its payment succeeded, so failed and pending payments never show;
 * backed-out bookings are not JOINED; a refunded booking is left out even if
 * its row was not moved yet; a cancelled pod has nothing to announce.
 */

const MAPS_SEARCH = 'https://www.google.com/maps/search/?api=1&query=';
const PERSON_FIELDS = 'profile.first_name profile.last_name metadata.attendee_name_display';

interface StoredPerson {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null } | null;
  metadata?: { attendee_name_display?: string | null } | null;
}

const displayOf = (raw: string | null | undefined): AttendeeNameDisplay =>
  ATTENDEE_NAME_DISPLAYS.find((display) => display === raw) ?? DEFAULT_NAME_DISPLAY;

export const toPerson = (user: StoredPerson | undefined, seats = 1): AnnouncementPerson => ({
  first_name: user?.profile?.first_name ?? '',
  last_name: user?.profile?.last_name ?? '',
  display: displayOf(user?.metadata?.attendee_name_display),
  seats,
});

export async function loadPeople(ids: readonly (string | Types.ObjectId)[]): Promise<Map<string, StoredPerson>> {
  const unique = [...new Set(ids.map(String))].filter((id) => Types.ObjectId.isValid(id));
  if (unique.length === 0) return new Map();
  const users = await UserModel.find({ _id: { $in: unique } }).select(PERSON_FIELDS).lean<StoredPerson[]>();
  return new Map(users.map((user) => [String(user._id), user]));
}

interface LoadedPod {
  _id: Types.ObjectId;
  pod_id: string;
  pod_title: string;
  club_id: Types.ObjectId | null;
  pod_date_time: Date;
  pod_end_date_time?: Date | null;
  no_of_spots?: number | null;
  pod_attendees?: unknown[];
  extra_seats?: number | null;
  pod_type?: string;
  pod_amount?: number;
  pod_hosts_id?: Types.ObjectId[];
  pod_images_and_videos?: { url?: string | null; type?: string | null }[];
  deleted_at?: Date | null;
  is_hidden?: boolean;
}

export interface PodAnnouncement {
  data: AnnouncementData;
  /** The pod banner, put above the words where the provider allows it. */
  banner_url: string;
  club_id: string;
}

/** The first picture of the pod; a video cannot head a WhatsApp image message. */
const bannerOf = (pod: LoadedPod): string => pod.pod_images_and_videos?.find((media) => media.url && media.type !== 'VIDEO')?.url ?? '';

const priceOf = (pod: LoadedPod): string => (pod.pod_type === 'PAID' && (pod.pod_amount ?? 0) > 0 ? `₹${pod.pod_amount}` : 'FREE');

async function confirmedAttendees(pod: LoadedPod): Promise<AnnouncementPerson[]> {
  const hostIds = new Set((pod.pod_hosts_id ?? []).map(String));
  const members = await PodMemberModel.find({ pod_id: pod._id, status: 'JOINED', refund_status: { $ne: 'PROCESSED' } })
    .select('user_id seats joined_at created_at')
    .sort({ joined_at: 1, created_at: 1, _id: 1 })
    .lean<{ user_id: Types.ObjectId; seats?: number }[]>();
  const guests = members.filter((member) => !hostIds.has(String(member.user_id)));
  const people = await loadPeople(guests.map((member) => member.user_id));
  return guests.map((member) => toPerson(people.get(String(member.user_id)), normalizeSeats(member.seats ?? 1)));
}

/** Null when the pod is gone, cancelled, hidden or has no club. */
export async function loadPodAnnouncement(podId: string | Types.ObjectId): Promise<PodAnnouncement | null> {
  const pod = await PodModel.findById(podId).lean<LoadedPod>();
  if (!pod?.club_id || pod.deleted_at || pod.is_hidden) return null;
  const [club, hostsById, attendees, place, urls] = await Promise.all([
    ClubModel.findById(pod.club_id).select('club_id club_name').lean<{ club_id: string; club_name: string }>(),
    loadPeople(pod.pod_hosts_id ?? []),
    confirmedAttendees(pod),
    resolvePodPlace(pod, {}),
    getUrlConfigs(),
  ]);
  if (!club) return null;
  const total = pod.no_of_spots ?? 0;
  const remaining = podSeatsAvailable(pod);
  const mapsQuery = [place.label, place.detail].filter(Boolean).join(', ').trim();
  return {
    club_id: String(pod.club_id),
    banner_url: bannerOf(pod),
    data: {
      club_name: club.club_name,
      pod_name: pod.pod_title,
      pod_date: appDate(pod.pod_date_time),
      start_time: appTime(pod.pod_date_time),
      end_time: pod.pod_end_date_time ? appTime(pod.pod_end_date_time) : '',
      total_spots: total,
      price_or_free: priceOf(pod),
      pod_url: `${trimTrailingSlash(urls.mwebUrl)}/club/${club.club_id}/pod/${pod.pod_id}`,
      venue_name: place.label ?? '',
      google_maps_url: mapsQuery ? `${MAPS_SEARCH}${encodeURIComponent(mapsQuery)}` : '',
      hosts: (pod.pod_hosts_id ?? []).map((id) => toPerson(hostsById.get(String(id)))),
      attendees,
      confirmed_spots: total > 0 ? total - remaining : podSeatsTaken(pod),
      remaining_spots: remaining,
    },
  };
}

/** What a cancellation says. A cancelled pod is soft-deleted, so it is read even when `deleted_at` is set. */
export async function loadCancelledPod(podId: string | Types.ObjectId): Promise<Pick<AnnouncementData, 'club_name' | 'pod_name' | 'pod_date' | 'start_time'> | null> {
  const pod = await PodModel.findById(podId).setOptions({ includeDeleted: true }).select('pod_title pod_date_time club_id').lean<Pick<LoadedPod, 'pod_title' | 'pod_date_time' | 'club_id'>>();
  if (!pod?.club_id) return null;
  const club = await ClubModel.findById(pod.club_id).select('club_name').lean<{ club_name: string }>();
  if (!club) return null;
  return { club_name: club.club_name, pod_name: pod.pod_title, pod_date: appDate(pod.pod_date_time), start_time: appTime(pod.pod_date_time) };
}
