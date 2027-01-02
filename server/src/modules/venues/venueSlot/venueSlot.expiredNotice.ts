/**
 * A venue request that cancelled itself because nobody answered in time: the
 * pod's hosts are told exactly that — in the app (and on their phones) and by
 * email. No WhatsApp: the only approved host template says the venue rejected
 * the request, which is not what happened.
 */
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { contactName } from '@modules/pods/podChangeRequest/podChangeRequest.common';
import { sendEmail } from '@services/email/email.service';
import { appDate, appDateTime, appTime } from '@utils/app-time';
import { logs } from '@observability/log';
import { fill, translatorFor } from '@modules/venues/venueOffer/venueRequest.text';
import type { IVenueSlot } from './venueSlot.model';

export const EXPIRED_EMAIL = 'host-slot-expired';

interface ExpiredPod {
  pod_title?: string | null;
  pod_hosts_id?: unknown[] | null;
}

interface Host {
  _id: unknown;
  auth?: { email?: string | null } | null;
}

type ExpiredSlot = Pick<IVenueSlot, '_id' | 'venue_id' | 'start_at'>;

const failed = (operation: string, slot: ExpiredSlot, error: unknown) =>
  logs.server.error('venueSlot', operation, { error, slot_id: String(slot._id), msg: 'auto-cancel notice failed' });

/** In the app and as a push, worded in the lead host's language. */
async function tellInApp(pod: ExpiredPod, slot: ExpiredSlot, leadEmail: string, linkUrl: string) {
  try {
    const { notificationService } = await import('@modules/engagement/notification/notification.service');
    const t = await translatorFor(leadEmail);
    await notificationService.create({
      title: t('email.venueRequest.expiredTitle'),
      body: fill(t('email.venueRequest.expiredBody'), { pod: pod.pod_title ?? '', when: appDateTime(slot.start_at) }),
      link_url: linkUrl,
      scope: 'USER',
      target_user_ids: (pod.pod_hosts_id ?? []).map(String),
      silent: false,
    });
  } catch (error) {
    failed('notifyRequestExpired', slot, error);
  }
}

async function tellByEmail(pod: ExpiredPod, slot: ExpiredSlot, hosts: Host[]) {
  try {
    const venue = await VenueModel.findById(slot.venue_id).select('venue_name').lean();
    const title = pod.pod_title ?? '';
    await Promise.all(
      hosts
        .filter((host) => host.auth?.email)
        .map((host) =>
          sendEmail({
            to: String(host.auth?.email),
            subject: `Time ran out — ${title}`,
            template: EXPIRED_EMAIL,
            category: 'notification',
            vars: {
              name: contactName(host),
              pod_title: title,
              pod: title,
              date: appDate(slot.start_at),
              time: appTime(slot.start_at),
              venue: venue?.venue_name ?? '',
            },
          })
        )
    );
  } catch (error) {
    failed('emailRequestExpired', slot, error);
  }
}

/** Best effort and never throws: the cancel itself has already happened. Called once, by the sweep's decline. */
export async function notifyRequestExpired(pod: ExpiredPod, slot: ExpiredSlot, linkUrl: string): Promise<void> {
  let hosts: Host[] = [];
  try {
    hosts = await UserModel.find({ _id: { $in: pod.pod_hosts_id ?? [] } })
      .select('auth.email profile.first_name profile.last_name')
      .lean();
  } catch (error) {
    failed('notifyRequestExpired', slot, error);
  }
  const lead = hosts.find((host) => String(host._id) === String(pod.pod_hosts_id?.[0])) ?? hosts[0];
  await tellInApp(pod, slot, String(lead?.auth?.email ?? ''), linkUrl);
  await tellByEmail(pod, slot, hosts);
}
