/**
 * Tells the host, in their own language, what Duncit decided about their venue:
 * in-app and push for both answers, and an email with the reason for a
 * rejection.
 */
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { UserModel } from '@modules/access/user/user.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { CONTACT_FIELDS, contactEmail, contactName } from '@modules/pods/podChangeRequest/podChangeRequest.common';
import { fill, translatorFor, type Translate } from '@modules/venues/venueOffer/venueRequest.text';
import { logs } from '@observability/log';
import { sendEmail } from '@services/email/email.service';
import { escapeHtml } from '@utils/html';
import { trimTrailingSlash } from '@utils/url';
import { HOST_VENUE_REASON_MAX, type HostVenueRejectReason } from './hostVenue.model';

export interface HostVenueReader {
  userId: string;
  email: string;
  name: string;
  t: Translate;
}

/** The lead host, with the words of their own language. */
export async function readerFor(userId: string): Promise<HostVenueReader> {
  const host = await UserModel.findById(new Types.ObjectId(userId)).select(CONTACT_FIELDS).lean();
  const email = contactEmail(host);
  return { userId, email, name: contactName(host), t: await translatorFor(email) };
}

/** The set reasons as sentences, then the reviewer's own words. "Other" is only those words. */
export function hostVenueRejectionText(t: Translate, codes: readonly HostVenueRejectReason[], note: string): string {
  const lines = codes.filter((code) => code !== 'OTHER').map((code) => t(`email.hostVenue.reasons.${code}`));
  return [...lines, note].filter(Boolean).join(' ').slice(0, HOST_VENUE_REASON_MAX);
}

export interface HostVenueDecision {
  podDocId: string;
  podTitle: string;
  reader: HostVenueReader;
  venueName: string;
  approved: boolean;
  reason: string;
}

async function emailRejection(decision: HostVenueDecision): Promise<void> {
  const { reader } = decision;
  if (!reader.email) return;
  const { appUrl } = await getUrlConfigs();
  await sendEmail({
    to: reader.email,
    subject: `Venue not approved: ${decision.podTitle}`,
    template: 'host-venue-rejected',
    category: 'notification',
    vars: {
      name: escapeHtml(reader.name),
      pod: escapeHtml(decision.podTitle),
      venue: escapeHtml(decision.venueName),
      reason: escapeHtml(decision.reason),
      pod_url: `${trimTrailingSlash(appUrl)}/host/pod-pending/${decision.podDocId}`,
    },
  });
}

/** Best-effort: the decision is already saved, so a failed notice is logged, not thrown. */
export async function notifyHostVenueDecision(decision: HostVenueDecision): Promise<void> {
  const { reader } = decision;
  const key = decision.approved ? 'approved' : 'rejected';
  const values = { pod: decision.podTitle, venue: decision.venueName, reason: decision.reason };
  const failed = (step: string) => (error: unknown) =>
    logs.server.warn('hostVenue', step, { error, pod_id: decision.podDocId });
  await notificationService
    .create({
      scope: 'USER',
      target_user_ids: [reader.userId],
      title: fill(reader.t(`email.hostVenue.${key}Title`), values).slice(0, 120),
      // The whole reason: it is what the host has to act on.
      body: fill(reader.t(`email.hostVenue.${key}Body`), values),
      link_url: `/host/pod-pending/${decision.podDocId}`,
      silent: false,
    })
    .catch(failed('notifyHostVenueDecision'));
  if (!decision.approved) await emailRejection(decision).catch(failed('emailRejection'));
}

/** The pod's date passed unapproved: said once, in the app and as a push. */
export async function notifyHostVenueClosed(
  closed: Pick<HostVenueDecision, 'podDocId' | 'podTitle' | 'reader' | 'venueName'>
): Promise<void> {
  const { reader } = closed;
  const values = { pod: closed.podTitle, venue: closed.venueName };
  await notificationService
    .create({
      scope: 'USER',
      target_user_ids: [reader.userId],
      title: fill(reader.t('email.hostVenue.expiredTitle'), values).slice(0, 120),
      body: fill(reader.t('email.hostVenue.expiredBody'), values),
      link_url: `/host/pod-pending/${closed.podDocId}`,
      silent: false,
    })
    .catch((error: unknown) =>
      logs.server.warn('hostVenue', 'notifyHostVenueClosed', { error, pod_id: closed.podDocId })
    );
}
