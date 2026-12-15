/**
 * Who hears that a cancelled pod is back on: its hosts, the venue that agreed
 * to the booking, and everyone still booked — and, separately, the people whose
 * booking the cancellation refunded, who are told the pod is back and that they
 * need to book again. In-app only: email and WhatsApp copy lives in the
 * Communications Portal, never in code. Best effort — a reopened pod stands
 * whatever a notification does.
 */
import { logs } from '@observability/log';
import { podNotificationLink } from './pod.shared';
import type { VoidedBooking } from './pod.revoke.plan';
import type { IPod } from './pod.model';

const uniq = (ids: readonly unknown[]) => [...new Set(ids.filter(Boolean).map(String))];

export async function notifyPodReopened(pod: IPod, voided: VoidedBooking[], slugMap: Map<string, string>): Promise<void> {
  const podId = String(pod._id);
  const link = podNotificationLink(pod, slugMap);
  const booked = uniq([
    ...pod.pod_hosts_id,
    ...pod.pod_attendees,
    pod.venue_agreement?.venue_owner_user_id,
  ]);
  const refunded = uniq(voided.map((v) => v.user_id)).filter((id) => !booked.includes(id));
  try {
    const { notificationService } = await import('@modules/engagement/notification/notification.service');
    if (booked.length) {
      await notificationService.create({
        title: `${pod.pod_title} is back on`,
        body: `Duncit reopened ${pod.pod_title}. It runs as planned and existing bookings stand.`,
        scope: 'USER',
        target_user_ids: booked,
        link_url: link,
        silent: false,
      });
    }
    if (refunded.length) {
      await notificationService.create({
        title: `${pod.pod_title} is back on`,
        body: `Duncit reopened ${pod.pod_title}. Your refund stands — book again if you would like to join.`,
        scope: 'USER',
        target_user_ids: refunded,
        link_url: link,
        silent: false,
      });
    }
  } catch (error) {
    logs.server.error('pod', 'notifyPodReopened', { error, pod_id: podId });
  }
}
