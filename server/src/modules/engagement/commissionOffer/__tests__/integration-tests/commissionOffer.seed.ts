/**
 * Hosts, venues, campaigns and pods for the commission offer suites, against a
 * real Mongo. Not a test file (no `.test.ts`): jest loads it through the suites.
 */
import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { effectiveGstPct } from '@modules/finance/finance/gstRegistration';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { commissionOfferService } from '../../commissionOffer.service';
import { offersForNextPod } from '../../commissionOffer.live';
import { claimOffersForPod } from '../../commissionOffer.usage';
import { CommissionOfferMemberModel, CommissionOfferModel } from '../../commissionOffer.model';

export const ACTOR = String(new Types.ObjectId());
export const DAY = 86_400_000;
let seq = 0;
/** A number no other seed has used. */
export const next = () => {
  seq += 1;
  return seq;
};

export const input = (over: Record<string, unknown> = {}) => ({
  name: 'Diwali zero commission',
  description: 'A <b>thank you</b>',
  discount_pct: 100,
  components: ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'],
  pods_per_member: 1,
  starts_at: new Date(Date.now() - DAY).toISOString(),
  ends_at: new Date(Date.now() + 30 * DAY).toISOString(),
  ...over,
});

export async function seedHost(name = 'Asha') {
  const user = await UserModel.create({
    auth: { email: `co-host${next()}@x.com` },
    profile: { first_name: name, last_name: 'Host' },
    finance: { host_commission_pct: 10 },
    metadata: { role_keys: ['HOST'] },
  });
  return user._id as Types.ObjectId;
}

export async function seedVenue(owner: Types.ObjectId, name = 'Sunset Cafe') {
  const venue = await VenueModel.create({
    owner_user_id: owner,
    venue_name: name,
    owner_email: `co-venue${next()}@x.com`,
    owner_name: 'Meera',
    city: 'Noida',
    venue_commission_pct: 20,
    status: 'APPROVED',
    is_active: true,
  });
  return venue._id as Types.ObjectId;
}

/** A published campaign given to one host. */
export async function runningOffer(host: Types.ObjectId, over: Record<string, unknown> = {}) {
  const draft = await commissionOfferService.create(input(over), ACTOR);
  await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
  await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
  return draft.id;
}

export async function seedPod(host: Types.ObjectId, over: Record<string, unknown> = {}) {
  return PodModel.create({
    pod_id: `co-pod-${next()}`,
    pod_title: 'Sunset Pod',
    pod_hosts_id: [host],
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    // Already over: a host may complete it.
    pod_date_time: new Date(Date.now() - 5 * 3_600_000),
    pod_type: 'PAID',
    ...over,
  });
}

/** A paid booking whose guest was marked present — what a pod settles on. */
export async function seedPayment(podId: Types.ObjectId, total: number) {
  const payment = await PaymentModel.create({
    payment_id: `co-pay-${next()}`,
    user_id: new Types.ObjectId(),
    user_name: 'Buyer',
    user_email: 'buyer@x.com',
    subtotal: total,
    total,
    // A real booking freezes the GST rate its quote was charged at.
    gst_pct: effectiveGstPct(await getFinanceSettings()),
    status: 'SUCCESS',
    pod_id: podId,
  });
  const member = await PodMemberModel.create({ pod_id: podId, user_id: payment.user_id, status: 'JOINED', payment_id: payment._id });
  await TicketModel.create({
    ticket_code: `CO-${next()}`,
    membership_id: member._id,
    pod_id: podId,
    user_id: payment.user_id,
    status: 'CHECKED_IN',
    checked_in_at: new Date(),
  });
}

/** A pod created while the host held the offer, as podService.create leaves it. */
export async function podOnOffer(host: Types.ObjectId, over: Record<string, unknown> = {}) {
  const id = new Types.ObjectId();
  const commission_offers = await claimOffersForPod(id, 'Sunset Pod', await offersForNextPod({ hostUserIds: [host], venueId: over.venue_id }));
  return seedPod(host, { _id: id, commission_offers, ...over });
}

export const memberOf = (host: Types.ObjectId) => CommissionOfferMemberModel.findOne({ user_id: host }).lean();
