import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { ClubFollowerModel } from '@modules/access/user/relations/clubFollower.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podSeatsAvailable, podSeatsTaken } from '@modules/pods/pod/pod.seats';
import { loadPodClubSlugMap, podNotificationLink } from '@modules/pods/pod/pod.service';
import { podImageAssets } from '@modules/platform/whatsapp/whatsapp.assets';
import { notifyEach } from '@services/notify/notify.service';
import { loadNotifyRecipients, recipientName } from '@services/notify/notify.recipients';
import { appDate } from '@utils/app-time';
import { trimTrailingSlash } from '@utils/url';
import { DEFAULT_FOLLOWER_UPDATE_EVERY } from './clubWa.constants';
import { ClubWaSettingsModel } from './clubWa.model';

/** Followers are read and messaged this many at a time. */
const BATCH = 500;

interface BookedPod {
  _id: Types.ObjectId;
  pod_id?: string;
  pod_title: string;
  pod_date_time: Date;
  club_id?: Types.ObjectId | null;
  no_of_spots?: number | null;
  extra_seats?: number | null;
  pod_attendees?: Types.ObjectId[];
  pod_images_and_videos?: { url: string; type?: string }[];
}

type Recipients = Awaited<ReturnType<typeof loadNotifyRecipients>>;

/** Every follower of a club, a batch at a time (never all in memory), minus `skip`. Answers how many were handed over. */
export async function forEachFollowerBatch(clubId: Types.ObjectId, skip: ReadonlySet<string>, send: (ids: string[], users: Recipients) => Promise<void>, size = BATCH): Promise<number> {
  let after: Types.ObjectId | null = null;
  let count = 0;
  for (;;) {
    const page: { _id: Types.ObjectId; user_id: Types.ObjectId }[] = await ClubFollowerModel.find({ club_id: clubId, ...(after ? { _id: { $gt: after } } : {}) })
      .select('user_id')
      .sort({ _id: 1 })
      .limit(size)
      .lean();
    if (page.length === 0) return count;
    after = page[page.length - 1]._id;
    const ids = page.map((row) => String(row.user_id)).filter((id) => !skip.has(id));
    const users = await loadNotifyRecipients(ids);
    await send(ids, users);
    count += ids.filter((id) => users.has(id)).length;
    if (page.length < size) return count;
  }
}

/** Whether this booking is one the club's setting tells followers about. */
export function isUpdateDue(mode: string | undefined, every: number | undefined, taken: number): boolean {
  if (mode === 'EVERY_JOIN') return taken > 0;
  if (mode === 'EVERY_N_JOINS') {
    const n = every && every > 1 ? every : DEFAULT_FOLLOWER_UPDATE_EVERY;
    return taken > 0 && taken % n === 0;
  }
  return false;
}

/**
 * Someone booked one of a club's pods: when the club chose to (every booking, or every Nth),
 * each follower who is not already in the pod gets the USER_CLUB_POD_UPDATE template — the
 * pod, its date, the spots left and its link. Off by default. A full or past pod tells no
 * one. The entity id is the pod and its booking count, so a replayed booking, or two
 * bookings racing to the same count, is one message per person; whether it is sent at all
 * (template approved, scenario on, the person's marketing consent) is the WhatsApp funnel's.
 * Never throws into the booking.
 */
export async function tellFollowersOfBooking(podId: unknown): Promise<void> {
  try {
    if (!Types.ObjectId.isValid(String(podId))) return;
    const pod = await PodModel.findById(podId)
      .select('pod_id pod_title pod_date_time club_id no_of_spots extra_seats pod_attendees pod_images_and_videos')
      .lean<BookedPod>();
    if (!pod?.club_id || new Date(pod.pod_date_time) <= new Date()) return;
    const settings = await ClubWaSettingsModel.findOne({ club_id: pod.club_id }).select('follower_update_mode follower_update_every').lean();
    const taken = podSeatsTaken(pod);
    const remaining = podSeatsAvailable(pod);
    if (remaining <= 0 || !isUpdateDue(settings?.follower_update_mode, settings?.follower_update_every, taken)) return;

    const [club, urls, slugById] = await Promise.all([
      ClubModel.findById(pod.club_id).select('club_name').lean<{ club_name: string }>(),
      getUrlConfigs(),
      loadPodClubSlugMap([pod]),
    ]);
    if (!club) return;
    const link = `${trimTrailingSlash(urls.mwebUrl)}${podNotificationLink(pod, slugById) || ''}`;
    const inPod = new Set((pod.pod_attendees ?? []).map(String));
    const entityId = `club-pod-update:${String(pod._id)}:${taken}`;
    const assets = podImageAssets(pod.pod_images_and_videos);
    const date = appDate(pod.pod_date_time);

    await forEachFollowerBatch(pod.club_id, inPod, (ids, users) =>
      notifyEach(
        ids.flatMap((id) => {
          const user = users.get(id);
          if (!user) return [];
          const name = recipientName(user);
          return [{ event: 'USER_CLUB_POD_UPDATE', entityId, user, name, assets, params: [name, club.club_name, pod.pod_title, date, String(remaining), link] }];
        })
      )
    );
  } catch (error) {
    logs.server.warn('clubWa.followers', 'tellFollowersOfBooking', { error });
  }
}
