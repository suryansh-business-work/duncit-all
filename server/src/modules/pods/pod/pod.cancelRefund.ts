/**
 * Pod cancellation side effects: the soft delete, the attendee refund claim
 * and the WhatsApp/email notices each cancellation path sends.
 */
import { podSeatsTaken } from './pod.seats';
import { trimTrailingSlash } from '@utils/url';
import { PodModel, type IPodRefundsDue } from './pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { venueSlotService } from '@modules/venues/venueSlot/venueSlot.service';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { podImageAssets } from '@modules/platform/whatsapp/whatsapp.assets';
import { sendHostPodAutoCancelledEmail } from '@services/email/email.service';
import { getUrlConfigs } from '@config/url-configs';
import { round2, settleCancelledPod } from './pod.cancelMoney';
import { podAuditService } from '@modules/pods/podAudit/podAudit.service';
import type { PodAuditSource } from '@modules/pods/podAudit/podAudit.model';
import { logs } from '@observability/log';
import { notifyEach, notifyEvent } from '@services/notify/notify.service';
import {
  loadClubSlugMap,
  notFound,
  podAudience,
  podDateLabel,
  podNotificationLink,
  podOwnerId,
  podTimeLabel,
} from './pod.shared';
import { applyProductDeltas } from './pod.products';
import { releaseOffersQuietly } from '@modules/engagement/commissionOffer/commissionOffer.usage';
import { notifyPartnersOfCancellation } from './pod.cancelPartners';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';

/** Who cancelled a pod — doubles as the refund metadata tag and the audit source.
 * SYSTEM is the auto-cancel sweep: no human pressed anything. */
type PodCancelInitiator = 'HOST' | 'VENUE_OWNER' | 'ADMIN' | 'CLUB_ADMIN' | 'SYSTEM';

/** The WhatsApp scenario each cancel path fires. Duncit and a club admin share
 * one template — the attendee is told the platform cancelled it either way. */
const WA_CANCEL_EVENT: Record<PodCancelInitiator, string> = {
  HOST: 'USER_POD_CANCELLED_BY_HOST',
  VENUE_OWNER: 'USER_POD_CANCELLED_BY_VENUE',
  ADMIN: 'USER_POD_CANCELLED_BY_DUNCIT',
  CLUB_ADMIN: 'USER_POD_CANCELLED_BY_DUNCIT',
  // The sweep speaks as the platform: the attendee is told Duncit cancelled it.
  SYSTEM: 'USER_POD_CANCELLED_BY_DUNCIT',
};

/** The service method a cancellation's failures are filed under. */
const CANCEL_LOG_COMPONENT: Record<PodCancelInitiator, string> = {
  HOST: 'hostRemove',
  VENUE_OWNER: 'venueCancelPod',
  ADMIN: 'remove',
  CLUB_ADMIN: 'remove',
  SYSTEM: 'systemCancelPod',
};

/**
 * Soft-deletes a pod exactly once. The `deleted_at` flip is a CONDITIONAL write,
 * so when two cancels race only one caller gets `true` back — the loser must not
 * fan out a second round of cancellation emails or dock the venue's health
 * twice. Returns false when the pod was already cancelled.
 */
export async function softDeletePod(
  id: string,
  audit?: { actorUserId?: string | null; source: PodAuditSource; note?: string | null },
  /** What the cancellation owes its guests, saved by the same write so it cannot be forgotten. */
  refundsDue?: IPodRefundsDue
): Promise<boolean> {
  const doc = await PodModel.findById(id).setOptions({ includeDeleted: true });
  if (!doc) notFound();
  if (doc!.deleted_at) return false;
  // Claim the delete FIRST, then release. The filter carries deleted_at itself,
  // so the soft-delete hook leaves it alone and the write only lands while the
  // pod is still live — only the winner goes on to release. Releasing before
  // the claim let two racing cancels both hand the reserved units back,
  // crediting the pool twice.
  const claimed = await PodModel.findOneAndUpdate(
    { _id: doc!._id, deleted_at: null },
    { $set: { deleted_at: new Date(), is_active: false, ...(refundsDue ? { cancel_refunds_due: refundsDue } : {}) } },
    { new: true }
  ).setOptions({ includeDeleted: true });
  if (!claimed) return false;
  // The cancellation is committed; a failed release must not stop the refunds
  // that follow it. It is logged for an operator to put right.
  try {
    await applyProductDeltas(doc!.product_requests ?? [], []);
    await venueSlotService.releaseForCancelledPod(String(doc!._id));
  } catch (err) {
    logs.server.error('pod', 'softDeletePod', {
      error: err,
      pod_id: String(doc!._id),
      msg: 'releasing the slot or reserved inventory failed',
    });
  }
  // The cancelled pod's commission offers are free for the host's next one.
  await releaseOffersQuietly(doc!._id, 'POD_CANCELLED');
  await podAuditService.record({
    pod: claimed,
    action: 'DELETE',
    source: audit?.source ?? 'SYSTEM',
    actorUserId: audit?.actorUserId,
    note: audit?.note,
  });
  return true;
}

/**
 * The money-and-mail half of a pod cancellation, shared by the host delete and
 * the venue-owner cancel flows: snapshot the audience, commit the soft delete,
 * refund every SUCCESS payment, then best-effort email a cancellation note
 * to each attendee and a refund note to each payer. Returns the refunded count,
 * or null when a concurrent cancel had already committed the delete — the
 * caller must then skip every follow-up effect rather than double-apply it.
 *
 * Whoever cancels, and whatever the venue charges for it, an attendee gets back
 * everything they paid that has not been refunded already: a charge that falls on
 * a guest who did not cancel is not allowed (E-Commerce Rules 2020, r. 4(8)).
 * There is deliberately no percentage to pass in.
 *
 * Whether the refund is PAID or merely SCHEDULED is not this function's
 * decision — `refundHoldReleaseAt` answers it from one admin setting, for every
 * cancellation path at once, so no caller can hold on one route and pay on
 * another. The count returned is payments ACTIONED either way.
 */
export async function refundAndNotifyCancellation(
  doc: any,
  actorUserId: string,
  reason: string,
  initiatedBy: PodCancelInitiator,
  // Left out of the attendee fan-out because they are told separately. Defaults
  // to the actor; the SYSTEM sweep has no actor but still mails the host itself.
  excludeUserId = actorUserId
): Promise<number | null> {
  const logComponent = CANCEL_LOG_COMPONENT[initiatedBy];

  // The delete is claimed BEFORE any money moves, so of two cancels racing on
  // one pod exactly one refunds, mails and reports the count — the loser stops
  // here with nothing done. Refunding first let the loser claim the payments
  // while the other call won the delete, and then neither of them sent the
  // refund notes or quoted the refund. The audience is snapshotted from `doc`.
  const audience = await podAudience(doc, excludeUserId);
  const due: IPodRefundsDue = { at: new Date(), reason, initiated_by: initiatedBy, actor_user_id: actorUserId };
  const won = await softDeletePod(String(doc._id), { actorUserId, source: initiatedBy, note: reason }, due);
  // Another cancel committed first and owns the refunds and the notices.
  if (!won) return null;

  const refunds = await settleCancelledPod(doc, due);
  // Keyed by payer and SUMMED: one person can hold several payments for a pod
  // (a second seat, a re-try), every one of them is refunded, and keeping
  // only the last document quoted them a fraction of their refund.
  const refundedByUser = new Map<string, { total: number; currency_symbol: string }>();
  for (const { payment, refund } of refunds) {
    const payerId = String(payment.user_id);
    const soFar = refundedByUser.get(payerId);
    refundedByUser.set(payerId, { total: round2((soFar?.total ?? 0) + refund), currency_symbol: payment.currency_symbol });
  }

  // A cancelled pod must not leave a Request Change sitting in the admin queue
  // for a pod that no longer exists — nor keep its "one live request per pod per
  // role" index held.
  //
  // Wrapped INCLUDING the dynamic import: `closeAllForPod` swallows its own
  // errors, but a module that fails to resolve throws before it is ever called,
  // and by this line the refunds have already been written.
  try {
    const { podChangeRequestService } = await import(
      '@modules/pods/podChangeRequest/podChangeRequest.service'
    );
    await podChangeRequestService.closeAllForPod(String(doc._id), reason);
  } catch (err) {
    logs.server.error('pod', logComponent, {
      error: err,
      msg: 'closing open change requests failed',
    });
  }

  // The payers' refund notes went out with their refunds. This is the one
  // cancellation message, email and WhatsApp alike: who cancelled, the refund and
  // how long it takes. A held refund is quoted here too: the guest is told what
  // is coming, only not that it is on its way.
  await whatsappPodCancellation(doc, initiatedBy, audience, refundedByUser);
  // The club's WhatsApp group hears it once per pod, whoever cancelled it.
  await import('@modules/clubs/clubWhatsapp/clubWa.events')
    .then(({ recordClubWaEvent }) => recordClubWaEvent({ trigger: 'POD_CANCELLED', key: `pod:${String(doc._id)}`, pod_id: doc._id, club_id: doc.club_id }))
    .catch((error) => logs.server.warn('pod.cancelRefund', 'clubWhatsapp', { error }));
  await notifyPartnersOfCancellation(doc, initiatedBy, actorUserId);

  return refunds.length;
}

/** The refund as an email prints it: with its currency, or as a dash. */
const refundLabel = (refund?: { total: number; currency_symbol: string }): string =>
  refund && refund.total > 0 ? `${refund.currency_symbol}${refund.total}` : '—';

/**
 * The same cancellation over WhatsApp, one attendee at a time — AiSensy
 * rate-limits, so a 40-attendee pod fanned out in parallel is 40 concurrent
 * POSTs. The send never throws; every outcome lands in the WhatsApp log.
 *
 * The template quotes a refund and how long it takes, so the working-days
 * promise comes from Finance Settings rather than a constant here.
 */
async function whatsappPodCancellation(
  doc: any,
  initiatedBy: PodCancelInitiator,
  audience: Awaited<ReturnType<typeof podAudience>>,
  refundedByUser: Map<string, { total: number; currency_symbol: string }>
) {
  const [{ mwebUrl }, financeSettings, clubSlugById] = await Promise.all([
    getUrlConfigs(),
    getFinanceSettings(),
    loadClubSlugMap([doc]),
  ]);
  const path = podNotificationLink(doc, clubSlugById);
  const podLink = path ? `${trimTrailingSlash(mwebUrl)}${path}` : '';
  // `notifyEach`, not `sendEach`: the same fan-out now also sends
  // `user-pod-cancelled-by-host` / `-venue` / `-duncit`, filled from this very
  // array. `podAudience` already carries each attendee's address.
  await notifyEach(
    audience.map((attendee) => ({
      event: WA_CANCEL_EVENT[initiatedBy],
      email: attendee.email,
      entityId: String(doc._id),
      user: attendee.user,
      name: attendee.name,
      assets: podImageAssets(doc.pod_images_and_videos),
      params: [
        attendee.name,
        doc.pod_title,
        doc.pod_title,
        podDateLabel(doc),
        podTimeLabel(doc),
        // An attendee who paid nothing is still owed the news; the template
        // prints the rupee sign itself, so the figure carries no symbol.
        String(refundedByUser.get(attendee.user_id)?.total ?? 0),
        podLink,
        String(financeSettings.refund_processing_days),
      ],
      // The EMAIL renders the figure on its own, with no symbol printed around
      // it, so it needs one — and "nothing to refund" reads better than "0".
      vars: { refund_amount: refundLabel(refundedByUser.get(attendee.user_id)) },
    }))
  );
}

/** Tell the host their own cancellation went through, with what it cost the
 * people who had booked. Fires beside the attendee fan-out, not inside it — the
 * host is excluded from that audience. */
export async function whatsappHostCancellationRequested(doc: any, hostUserId: string) {
  const host: any = await UserModel.findById(hostUserId)
    // `auth.email` alongside the phone fields: the notify funnel reads the
    // address off this document, and a narrower projection would send the
    // WhatsApp message and skip the email without saying so.
    .select('profile.first_name profile.last_name auth.email auth.phone communication.whatsapp')
    .lean();
  const venue: any = doc.venue_id
    ? await VenueModel.findById(doc.venue_id).select('venue_name').lean()
    : null;
  const hostName = `${host?.profile?.first_name ?? ''} ${host?.profile?.last_name ?? ''}`.trim() || 'there';
  await notifyEvent({
    event: 'HOST_POD_CANCELLATION_REQUESTED',
    entityId: String(doc._id),
    user: host,
    name: hostName,
    assets: podImageAssets(doc.pod_images_and_videos),
    params: [
      hostName,
      doc.pod_title,
      doc.pod_title,
      podDateLabel(doc),
      podTimeLabel(doc),
      venue?.venue_name ?? '',
      String(podSeatsTaken(doc)),
    ],
  });
}

/** Tell the host the platform cancelled their pod for them — the auto-cancel is
 * the one cancellation the host did not see coming, so silence here would read
 * as the pod simply vanishing. Email AND WhatsApp: a host with no address on
 * file used to hear nothing at all. */
export async function emailHostAutoCancelled(doc: any) {
  try {
    const host: any = await UserModel.findById(podOwnerId(doc))
      .select('profile.first_name profile.last_name auth.email auth.phone communication.whatsapp')
      .lean();
    const email = host?.auth?.email;
    const venue: any = doc.venue_id
      ? await VenueModel.findById(doc.venue_id).select('venue_name').lean()
      : null;
    const hostName =
      `${host?.profile?.first_name ?? ''} ${host?.profile?.last_name ?? ''}`.trim() || 'there';
    await whatsappService.send({
      event: 'HOST_POD_AUTO_CANCELLED',
      entityId: String(doc._id),
      user: host,
      name: hostName,
      assets: podImageAssets(doc.pod_images_and_videos),
      params: [hostName, doc.pod_title, podDateLabel(doc), podTimeLabel(doc), String(podSeatsTaken(doc))],
    });
    if (!email) return;
    await sendHostPodAutoCancelledEmail({
      to: email,
      name: hostName,
      pod_title: doc.pod_title,
      date: podDateLabel(doc),
      time: podTimeLabel(doc),
      venue: venue?.venue_name ?? '',
      spots: String(podSeatsTaken(doc)),
    });
  } catch (err) {
    logs.server.error('pod', 'systemCancelPod', {
      error: err,
      msg: 'host auto-cancel email failed',
    });
  }
}
