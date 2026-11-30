/**
 * A pod's side of the Loyalty commission offers: keeping the offers frozen on it
 * in step when the pod is edited, resubmitted, declined or brought back. The
 * pod's own write always stands — a failure here is logged and the pod simply
 * settles on the offers it carries.
 */
import { logs } from '@observability/log';
import { isFreePod, PodModel, type IPod } from './pod.model';
import { reclaimOffersOfPod, syncOffersOfPod, type StoredPodOffer } from '@modules/engagement/commissionOffer/commissionOffer.usage';

/** What a pod's offers are judged on. */
type OfferedDoc = Pick<
  IPod,
  '_id' | 'pod_title' | 'pod_type' | 'pod_hosts_id' | 'venue_id' | 'commission_offers' | 'completed_at' | 'deleted_at' | 'venue_approval_status'
>;

const synced = (pod: OfferedDoc) => ({
  _id: pod._id,
  pod_title: pod.pod_title,
  // Named field by field: a hydrated subdocument spreads to nothing.
  commission_offers: (pod.commission_offers ?? []).map((offer) => ({
    offer_id: offer.offer_id,
    member_id: offer.member_id,
    kind: offer.kind,
    user_id: offer.user_id,
    venue_id: offer.venue_id ?? null,
    name: offer.name,
    discount_pct: offer.discount_pct,
    components: [...offer.components],
  })),
  pod_hosts_id: pod.pod_hosts_id,
  // A venue that said no is not this pod's venue any more.
  venue_id: pod.venue_approval_status === 'DECLINED' ? null : pod.venue_id,
  is_free: isFreePod({ pod_type: pod.pod_type }),
});

const store = (podId: unknown, offers: readonly StoredPodOffer[]) =>
  PodModel.updateOne({ _id: podId }, { $set: { commission_offers: offers } });

/** After an edit, a resubmit or a venue's decline. A settled or cancelled pod keeps what it has. */
export async function resyncCommissionOffers(pod: OfferedDoc): Promise<void> {
  if (pod.completed_at || pod.deleted_at) return;
  try {
    const next = await syncOffersOfPod(synced(pod));
    if (next) await store(pod._id, next);
  } catch (error) {
    logs.server.error('commissionOffer', 'resync', { error, pod_id: String(pod._id) });
  }
}

/** A cancelled pod coming back takes its offers again, where they are still there to take. */
export async function restoreCommissionOffers(pod: OfferedDoc): Promise<void> {
  if ((pod.commission_offers ?? []).length === 0) return;
  try {
    await store(pod._id, await reclaimOffersOfPod(synced(pod)));
  } catch (error) {
    logs.server.error('commissionOffer', 'restore', { error, pod_id: String(pod._id) });
  }
}
