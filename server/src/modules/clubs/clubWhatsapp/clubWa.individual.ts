import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { loadPodClubSlugMap, podNotificationLink } from '@modules/pods/pod/pod.service';
import { podImageAssets } from '@modules/platform/whatsapp/whatsapp.assets';
import { notifyEach } from '@services/notify/notify.service';
import { loadNotifyRecipients, recipientName } from '@services/notify/notify.recipients';
import { appDate } from '@utils/app-time';
import { trimTrailingSlash } from '@utils/url';

/**
 * The club automation's messages to ONE person, on AiSensy's approved
 * templates: the welcome when they follow a club and the note when they give
 * up a spot. Each is a scenario in the registry (USER_CLUB_WELCOME,
 * USER_BACKOUT_CONFIRMED) with a template draft that a person submits from
 * Communications › WhatsApp › Automation; until it is approved and switched on
 * the send is skipped and logged, never forced. The entity id is the same key
 * the club's group event uses, so a replayed call is one message.
 *
 * Fire-and-forget like the group events: a failure is logged, never thrown
 * into the follow or the backout.
 */

const valid = (id: unknown): id is string => typeof id === 'string' && Types.ObjectId.isValid(id);

/** "Welcome to <club>" for a NEW follow row. */
export async function sendClubWelcome(userId: string, clubId: unknown, key: string): Promise<void> {
  try {
    if (!valid(userId) || !Types.ObjectId.isValid(String(clubId))) return;
    const [users, club, urls] = await Promise.all([
      loadNotifyRecipients([userId]),
      ClubModel.findById(clubId).select('club_id club_name').lean<{ club_id: string; club_name: string }>(),
      getUrlConfigs(),
    ]);
    const user = users.get(userId) ?? null;
    if (!user || !club) return;
    const name = recipientName(user);
    const link = `${trimTrailingSlash(urls.mwebUrl)}/club/${club.club_id}`;
    await notifyEach([{ event: 'USER_CLUB_WELCOME', entityId: key, user, name, params: [name, club.club_name, link] }]);
  } catch (error) {
    logs.server.warn('clubWa.individual', 'sendClubWelcome', { error });
  }
}

/** "Your spot at <pod> is released" after a free cancel or a backout (whole or in part). */
export async function sendBackoutConfirmed(userId: string | null, podId: unknown, key: string): Promise<void> {
  try {
    if (!valid(userId) || !Types.ObjectId.isValid(String(podId))) return;
    const [users, pod, urls] = await Promise.all([
      loadNotifyRecipients([userId]),
      PodModel.findById(podId).setOptions({ includeDeleted: true }).select('pod_id pod_title pod_date_time club_id pod_images_and_videos').lean(),
      getUrlConfigs(),
    ]);
    const user = users.get(userId) ?? null;
    if (!user || !pod) return;
    const slugById = await loadPodClubSlugMap([pod]);
    const name = recipientName(user);
    const link = `${trimTrailingSlash(urls.mwebUrl)}${podNotificationLink(pod, slugById) || ''}`;
    await notifyEach([
      {
        event: 'USER_BACKOUT_CONFIRMED',
        entityId: key,
        user,
        name,
        assets: podImageAssets(pod.pod_images_and_videos),
        params: [name, pod.pod_title, appDate(pod.pod_date_time), link],
      },
    ]);
  } catch (error) {
    logs.server.warn('clubWa.individual', 'sendBackoutConfirmed', { error });
  }
}
