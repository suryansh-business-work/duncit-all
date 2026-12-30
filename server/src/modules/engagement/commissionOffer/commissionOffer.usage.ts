/**
 * The life of an offer on a pod: claimed when the pod is created, given back
 * when the pod is cancelled (or no longer belongs to the member), and stamped
 * with what it cost Duncit when the pod settles.
 *
 * `member.pods_used` is the counter the limit is enforced on. It only moves
 * through a conditional $inc in one transaction with a usage row, so two pods
 * created in the same second can never both take the last use, and a stop half
 * way never leaves a use counted that no pod holds.
 */
import { Types, type ClientSession } from 'mongoose';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { CommissionOfferMemberModel, CommissionOfferModel, CommissionOfferUsageModel, type ICommissionOfferUsage } from './commissionOffer.model';
import { offersForNextPod, type LiveCommissionOffer, type OfferParties } from './commissionOffer.live';
import {
  addsDiscount,
  applicableOffers,
  NOTHING_WAIVED,
  shareWaived,
  type CommissionWaived,
  type OfferedPod,
  type PodCommissionOffer,
} from './commissionOffer.rules';

const isDuplicate = (error: unknown) => (error as { code?: number })?.code === 11000;

/** An offer as the pod stores it. */
export interface StoredPodOffer extends PodCommissionOffer {
  offer_id: Types.ObjectId;
  member_id: Types.ObjectId;
  user_id: Types.ObjectId;
  venue_id: Types.ObjectId | null;
}

export const toStoredOffer = (offer: PodCommissionOffer): StoredPodOffer => ({
  offer_id: new Types.ObjectId(String(offer.offer_id)),
  member_id: new Types.ObjectId(String(offer.member_id)),
  kind: offer.kind,
  user_id: new Types.ObjectId(String(offer.user_id)),
  venue_id: offer.venue_id ? new Types.ObjectId(String(offer.venue_id)) : null,
  name: offer.name,
  discount_pct: offer.discount_pct,
  components: [...offer.components],
});

/** Take one use off a member, only while one is left. */
async function takeUse(memberId: unknown, podsLimit: number, session?: ClientSession): Promise<boolean> {
  const taken = await CommissionOfferMemberModel.updateOne(
    { _id: memberId, status: 'ACTIVE', pods_used: { $lt: podsLimit } },
    { $inc: { pods_used: 1 } },
    { session }
  );
  return taken.modifiedCount === 1;
}

const giveUseBack = (memberId: unknown, session?: ClientSession) =>
  CommissionOfferMemberModel.updateOne({ _id: memberId, pods_used: { $gt: 0 } }, { $inc: { pods_used: -1 } }, { session });

/** One offer claimed for one pod, or false when its last use went elsewhere first. */
async function claimOne(podId: Types.ObjectId, podTitle: string, offer: LiveCommissionOffer): Promise<boolean> {
  const { name: _name, ...stored } = toStoredOffer(offer);
  try {
    return await withTransaction(async (session) => {
      if (!(await takeUse(offer.member_id, offer.pods_limit, session))) return false;
      await CommissionOfferUsageModel.create([{ ...stored, pod_id: podId, pod_title: podTitle, reserved_at: new Date() }], { session });
      return true;
    });
  } catch (error) {
    // The pod already holds this offer. The use taken a moment ago went back with the transaction.
    if (isDuplicate(error)) return false;
    throw error;
  }
}

/** Frees one usage row and hands its use back. The conditional write makes a repeat a no-op. */
async function releaseOne(usage: Pick<ICommissionOfferUsage, '_id' | 'member_id'>, reason: string): Promise<void> {
  await withTransaction(async (session) => {
    const released = await CommissionOfferUsageModel.updateOne(
      { _id: usage._id, status: 'RESERVED' },
      { $set: { status: 'RELEASED', live: false, released_at: new Date(), release_reason: reason } },
      { session }
    );
    if (released.modifiedCount === 1) await giveUseBack(usage.member_id, session);
  });
}

/** Every claimed offer of a pod given back. Settled uses stay: that money moved. */
export async function releaseOffersOfPod(podId: unknown, reason: string): Promise<void> {
  const rows = await CommissionOfferUsageModel.find({ pod_id: podId, status: 'RESERVED' }).select('_id member_id').lean<ICommissionOfferUsage[]>();
  for (const row of rows) {
    // eslint-disable-next-line no-await-in-loop -- at most one HOST and one VENUE offer
    await releaseOne(row, reason);
  }
}

/** Best-effort release for a path that must finish whatever this answers. */
export async function releaseOffersQuietly(podId: unknown, reason: string): Promise<void> {
  try {
    await releaseOffersOfPod(podId, reason);
  } catch (error) {
    logs.server.error('commissionOffer', 'release', { error, pod_id: String(podId), reason });
  }
}

/**
 * Claims the offers a new pod was priced with. Either all of them are taken or
 * none: losing one to another pod created the same second would leave a pod
 * judged on rates it does not have, so the create is refused and simply
 * answered again on the rates that still apply.
 */
export async function claimOffersForPod(
  podId: Types.ObjectId,
  podTitle: string,
  offers: readonly LiveCommissionOffer[]
): Promise<StoredPodOffer[]> {
  for (const offer of offers) {
    // eslint-disable-next-line no-await-in-loop -- at most two, and the second only after the first
    if (!(await claimOne(podId, podTitle, offer))) {
      // eslint-disable-next-line no-await-in-loop
      await releaseOffersOfPod(podId, 'CLAIM_FAILED');
      throw new GraphQLError('Your commission offer was just used on another pod. Please check the earnings and create the pod again.', {
        extensions: { code: 'CONFLICT', reason: 'COMMISSION_OFFER_USED' },
      });
    }
  }
  return offers.map(toStoredOffer);
}

/** The pod as the re-check reads and writes it. */
export interface SyncedPod extends OfferedPod {
  _id: unknown;
  pod_title: string;
  commission_offers: PodCommissionOffer[];
  is_free: boolean;
}

/**
 * The offers a pod should carry after an edit, a resubmit or a venue's answer:
 * those that no longer belong to it are given back, and a host or a venue that
 * came onto it brings theirs. A kind the pod already holds is never swapped —
 * what was promised when it was created stands. Returns the new list, or null
 * when nothing changed.
 */
export async function syncOffersOfPod(pod: SyncedPod): Promise<StoredPodOffer[] | null> {
  const held = pod.commission_offers;
  const kept = pod.is_free ? [] : applicableOffers(pod);
  const keptKinds = new Set(kept.map((offer) => offer.kind));
  const dropped = held.filter((offer) => !keptKinds.has(offer.kind));
  for (const offer of dropped) {
    // eslint-disable-next-line no-await-in-loop
    const row = await CommissionOfferUsageModel.findOne({ pod_id: pod._id, kind: offer.kind, live: true }).select('_id member_id');
    // eslint-disable-next-line no-await-in-loop
    if (row) await releaseOne(row, 'POD_CHANGED');
  }
  const parties: OfferParties = { hostUserIds: pod.pod_hosts_id, venueId: pod.venue_id };
  // A use is never spent on an offer that lowers nothing the kept ones do not.
  const joining = pod.is_free
    ? []
    : (await offersForNextPod(parties)).filter((offer) => !keptKinds.has(offer.kind) && addsDiscount(kept, offer));
  const claimed: StoredPodOffer[] = [];
  for (const offer of joining) {
    // eslint-disable-next-line no-await-in-loop
    if (await claimOne(new Types.ObjectId(String(pod._id)), pod.pod_title, offer)) claimed.push(toStoredOffer(offer));
  }
  if (dropped.length === 0 && claimed.length === 0) return null;
  return [...kept.map(toStoredOffer), ...claimed];
}

/** Takes one released use again; null when there is none left to take. */
async function reclaimOne(podId: unknown, offer: PodCommissionOffer): Promise<StoredPodOffer | null> {
  const campaign = await CommissionOfferModel.findById(offer.offer_id).select('pods_per_member').lean();
  if (!campaign) return null;
  return withTransaction(async (session) => {
    if (!(await takeUse(offer.member_id, campaign.pods_per_member, session))) return null;
    const row = await CommissionOfferUsageModel.updateOne(
      { pod_id: podId, member_id: offer.member_id, status: 'RELEASED' },
      { $set: { status: 'RESERVED', live: true, released_at: null, release_reason: '' } },
      { session }
    );
    if (row.modifiedCount === 1) return toStoredOffer(offer);
    await giveUseBack(offer.member_id, session);
    return null;
  });
}

/**
 * A cancelled pod coming back takes its uses again. One whose use was spent on
 * another pod meanwhile comes back at standard commission for that line.
 * Returns the offers it still has.
 */
export async function reclaimOffersOfPod(pod: SyncedPod): Promise<StoredPodOffer[]> {
  const back: StoredPodOffer[] = [];
  for (const offer of pod.commission_offers) {
    // eslint-disable-next-line no-await-in-loop -- one use at a time: two offers may share a member's last use
    const reclaimed = await reclaimOne(pod._id, offer);
    if (reclaimed) back.push(reclaimed);
  }
  return back;
}

/** A settlement as the usage rows record it. */
export interface SettledOffers {
  offers: readonly PodCommissionOffer[];
  waived: CommissionWaived;
  revenue: number;
  host_receives: number;
  venue_receives: number;
}

/**
 * Stamps what a settled pod's offers cost. Idempotent — settling the same pod
 * again (a rejected payout resubmitted) overwrites the same rows — and a use
 * whose offer no longer applied to the pod is given back.
 */
export async function settleOffersOfPod(podId: unknown, settled: SettledOffers): Promise<void> {
  const shares = shareWaived(settled.offers, settled.waived);
  for (const [index, offer] of settled.offers.entries()) {
    const share = shares[index];
    // eslint-disable-next-line no-await-in-loop
    await CommissionOfferUsageModel.updateOne(
      { pod_id: podId, member_id: offer.member_id, live: true },
      {
        $set: {
          status: 'REDEEMED',
          settled_at: new Date(),
          pod_revenue: settled.revenue,
          host_receives: settled.host_receives,
          venue_receives: settled.venue_receives,
          waived_platform_fee: share.platform_fee,
          waived_host_commission: share.host_commission,
          waived_venue_commission: share.venue_commission,
          waived_club_admin: share.club_admin,
          waived_duncit: share.duncit_total,
        },
      }
    );
  }
  // Whatever is still only reserved was not part of this settlement.
  await releaseOffersOfPod(podId, 'NOT_APPLIED');
}
