/**
 * The offers a host and a venue hold RIGHT NOW: the running campaigns they were
 * added to with a pod still left on them. What Create a Pod previews, and what
 * `commissionOffer.usage` then claims for the pod it creates.
 */
import { Types } from 'mongoose';
import {
  CommissionOfferMemberModel,
  CommissionOfferModel,
  type ICommissionOffer,
  type ICommissionOfferMember,
} from './commissionOffer.model';
import {
  discountOf,
  NO_DISCOUNT,
  pickOffersForPod,
  type CommissionDiscount,
  type PodCommissionOffer,
} from './commissionOffer.rules';

/** An offer a member may use on their next pod, with what is left of it. */
export interface LiveCommissionOffer extends PodCommissionOffer {
  offer_id: string;
  member_id: string;
  user_id: string;
  venue_id: string | null;
  description: string;
  starts_at: Date;
  ends_at: Date;
  pods_limit: number;
  pods_used: number;
}

/** Who a pod is for. Either side may be unknown (an Auto Pod waiting for its host). */
export interface OfferParties {
  hostUserIds?: readonly unknown[] | null;
  venueId?: unknown;
}

const objectIds = (ids: readonly unknown[]): Types.ObjectId[] =>
  [...new Set(ids.map((id) => String(id ?? '')))].filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));

/** One member's hold on one campaign, as the previews and the pod snapshot carry it. */
export function toLiveOffer(
  offer: Pick<ICommissionOffer, '_id' | 'name' | 'description' | 'discount_pct' | 'components' | 'starts_at' | 'ends_at' | 'pods_per_member'>,
  member: Pick<ICommissionOfferMember, '_id' | 'kind' | 'user_id' | 'venue_id' | 'pods_used'>
): LiveCommissionOffer {
  return {
    offer_id: String(offer._id),
    member_id: String(member._id),
    kind: member.kind,
    user_id: String(member.user_id),
    venue_id: member.venue_id ? String(member.venue_id) : null,
    name: offer.name,
    description: offer.description ?? '',
    discount_pct: offer.discount_pct,
    components: [...offer.components],
    starts_at: offer.starts_at,
    ends_at: offer.ends_at,
    pods_limit: offer.pods_per_member,
    pods_used: member.pods_used ?? 0,
  };
}

/** Every running offer these parties hold with a pod left, best first within each kind. */
export async function liveOffersFor(parties: OfferParties, now: Date = new Date()): Promise<LiveCommissionOffer[]> {
  const hosts = objectIds(parties.hostUserIds ?? []);
  const venues = objectIds([parties.venueId]);
  const who = [
    ...(hosts.length > 0 ? [{ kind: 'HOST', user_id: { $in: hosts } }] : []),
    ...(venues.length > 0 ? [{ kind: 'VENUE', venue_id: { $in: venues } }] : []),
  ];
  if (who.length === 0) return [];
  const members = await CommissionOfferMemberModel.find({ status: 'ACTIVE', $or: who }).lean<ICommissionOfferMember[]>();
  if (members.length === 0) return [];
  const offers = await CommissionOfferModel.find({
    _id: { $in: members.map((m) => m.offer_id) },
    status: 'ACTIVE',
    starts_at: { $lte: now },
    ends_at: { $gte: now },
  }).lean<ICommissionOffer[]>();
  const offerOf = new Map(offers.map((offer) => [String(offer._id), offer]));
  return members.flatMap((member) => {
    const offer = offerOf.get(String(member.offer_id));
    return offer && member.pods_used < offer.pods_per_member ? [toLiveOffer(offer, member)] : [];
  });
}

/** The offers a pod by these parties would be created with. */
export const offersForNextPod = async (parties: OfferParties): Promise<LiveCommissionOffer[]> =>
  pickOffersForPod(await liveOffersFor(parties));

/** The discount a pod by these parties would be created with. */
export async function discountForNextPod(parties: OfferParties): Promise<CommissionDiscount> {
  const offers = await offersForNextPod(parties);
  return offers.length > 0 ? discountOf(offers) : { ...NO_DISCOUNT };
}
