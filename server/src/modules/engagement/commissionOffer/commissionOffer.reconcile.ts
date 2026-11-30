/**
 * Puts right the usage records a completion or a cancellation could not write:
 * the money itself is frozen on the pod's payout releases, so the record is
 * rebuilt from there and never recomputed.
 */
import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { CommissionOfferUsageModel } from './commissionOffer.model';
import { releaseOffersOfPod, settleOffersOfPod } from './commissionOffer.usage';
import { NOTHING_WAIVED } from './commissionOffer.rules';

const RUN_LIMIT = 200;

/** One completed pod's record, from its frozen releases. */
async function settleFromReleases(podId: unknown): Promise<void> {
  const [host, venue] = await Promise.all([
    PaymentReleaseModel.findOne({ pod_id: podId, kind: 'HOST_PAYMENT', status: { $ne: 'REJECTED' } }).sort({ created_at: -1 }).lean(),
    PaymentReleaseModel.findOne({ pod_id: podId, kind: 'VENUE_BILLING', status: { $ne: 'REJECTED' } }).sort({ created_at: -1 }).lean(),
  ]);
  // Completed with no payout release of its own (a free pod, a manual release): nothing was settled on the offer.
  if (!host?.breakdown) {
    await releaseOffersOfPod(podId, 'NOT_APPLIED');
    return;
  }
  await settleOffersOfPod(podId, {
    offers: host.breakdown.commission_offers ?? [],
    waived: host.breakdown.commission_waived ?? { ...NOTHING_WAIVED },
    revenue: host.breakdown.attended_total,
    host_receives: host.amount_requested,
    venue_receives: venue?.amount_requested ?? 0,
  });
}

/** Reserved uses of pods that have since completed or been cancelled. */
export async function reconcileSettledOffers(): Promise<number> {
  const podIds: Types.ObjectId[] = await CommissionOfferUsageModel.distinct('pod_id', { status: 'RESERVED' });
  if (podIds.length === 0) return 0;
  const done = await PodModel.find({
    _id: { $in: podIds },
    $or: [{ completed_at: { $ne: null } }, { deleted_at: { $ne: null } }],
  })
    .select('_id completed_at deleted_at')
    .setOptions({ includeDeleted: true })
    .limit(RUN_LIMIT)
    .lean();
  for (const pod of done) {
    try {
      // eslint-disable-next-line no-await-in-loop -- a repair job, one pod at a time
      await (pod.deleted_at ? releaseOffersOfPod(pod._id, 'POD_CANCELLED') : settleFromReleases(pod._id));
    } catch (error) {
      logs.server.error('commissionOffer', 'reconcile', { error, pod_id: String(pod._id) });
    }
  }
  return done.length;
}
