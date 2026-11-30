/**
 * Commission offers against a real Mongo: the campaign and who it is given to,
 * a pod taking its use and giving it back, the settlement at the reduced rates
 * with what it cost recorded, and the messages. The channels themselves are
 * faked; the money engine is the real one.
 */
import { Types } from 'mongoose';

jest.mock('@services/notify/notify.service', () => ({ notifyEvent: jest.fn(), notifyEach: jest.fn() }));
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { notifyEvent } from '@services/notify/notify.service';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { breakdownService } from '@modules/finance/finance/breakdown.service';
import { computePodSettlement } from '@modules/finance/finance/settlement.service';
import { paymentReleaseService } from '@modules/finance/finance/paymentRelease.service';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podService } from '@modules/pods/pod/pod.service';
import { resyncCommissionOffers, restoreCommissionOffers } from '@modules/pods/pod/pod.commissionOffers';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { UserModel } from '@modules/access/user/user.model';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { AudienceListModel } from '@modules/crm/marketing/audienceList.model';
import { makeContext } from '@test/harness';
import { commissionOfferAdminResolvers } from '../../commissionOffer.admin.resolver';
import { commissionOfferResolvers } from '../../commissionOffer.resolver';
import { commissionOfferService } from '../../commissionOffer.service';
import { commissionOfferStats } from '../../commissionOffer.stats';
import { offerGroups, searchHosts, searchVenues } from '../../commissionOffer.audience';
import { discountForNextPod, offersForNextPod } from '../../commissionOffer.live';
import { dispatchOfferMessages, runOfferMessageSweep } from '../../commissionOffer.notify';
import { reconcileSettledOffers } from '../../commissionOffer.reconcile';
import { claimOffersForPod, releaseOffersOfPod, releaseOffersQuietly } from '../../commissionOffer.usage';
import { CommissionOfferMemberModel, CommissionOfferModel, CommissionOfferUsageModel } from '../../commissionOffer.model';

const ACTOR = String(new Types.ObjectId());
const DAY = 86_400_000;
let seq = 0;

const input = (over: Record<string, unknown> = {}) => ({
  name: 'Diwali zero commission',
  description: 'A <b>thank you</b>',
  discount_pct: 100,
  components: ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'],
  pods_per_member: 1,
  starts_at: new Date(Date.now() - DAY).toISOString(),
  ends_at: new Date(Date.now() + 30 * DAY).toISOString(),
  ...over,
});

async function seedHost(name = 'Asha') {
  const user = await UserModel.create({
    auth: { email: `co-host${++seq}@x.com` },
    profile: { first_name: name, last_name: 'Host' },
    finance: { host_commission_pct: 10 },
    metadata: { role_keys: ['HOST'] },
  });
  return user._id as Types.ObjectId;
}

async function seedVenue(owner: Types.ObjectId, name = 'Sunset Cafe') {
  const venue = await VenueModel.create({
    owner_user_id: owner,
    venue_name: name,
    owner_email: `co-venue${++seq}@x.com`,
    owner_name: 'Meera',
    city: 'Noida',
    venue_commission_pct: 20,
    status: 'APPROVED',
    is_active: true,
  });
  return venue._id as Types.ObjectId;
}

/** A published campaign given to one host. */
async function runningOffer(host: Types.ObjectId, over: Record<string, unknown> = {}) {
  const draft = await commissionOfferService.create(input(over), ACTOR);
  await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
  await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
  return draft.id;
}

async function seedPod(host: Types.ObjectId, over: Record<string, unknown> = {}) {
  return PodModel.create({
    pod_id: `co-pod-${++seq}`,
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
async function seedPayment(podId: Types.ObjectId, total: number) {
  const payment = await PaymentModel.create({
    payment_id: `co-pay-${++seq}`,
    user_id: new Types.ObjectId(),
    user_name: 'Buyer',
    user_email: 'buyer@x.com',
    subtotal: total,
    total,
    status: 'SUCCESS',
    pod_id: podId,
  });
  const member = await PodMemberModel.create({ pod_id: podId, user_id: payment.user_id, status: 'JOINED', payment_id: payment._id });
  await TicketModel.create({
    ticket_code: `CO-${seq}`,
    membership_id: member._id,
    pod_id: podId,
    user_id: payment.user_id,
    status: 'CHECKED_IN',
    checked_in_at: new Date(),
  });
}

/** A pod created while the host held the offer, as podService.create leaves it. */
async function podOnOffer(host: Types.ObjectId, over: Record<string, unknown> = {}) {
  const id = new Types.ObjectId();
  const commission_offers = await claimOffersForPod(id, 'Sunset Pod', await offersForNextPod({ hostUserIds: [host], venueId: over.venue_id }));
  return seedPod(host, { _id: id, commission_offers, ...over });
}

const memberOf = (host: Types.ObjectId) => CommissionOfferMemberModel.findOne({ user_id: host }).lean();

beforeAll(async () => {
  await Promise.all([CommissionOfferMemberModel.createIndexes(), CommissionOfferUsageModel.createIndexes()]);
});

beforeEach(() => {
  jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  (notifyEvent as jest.Mock).mockReset().mockResolvedValue({
    wa: { status: 'SENT', reason: '', message_id: 'x' },
    mail: { accepted: ['a@x.com'], skipped: false },
  });
});

afterEach(async () => {
  // Publishing and adding message in the background: let that finish inside its own test.
  await new Promise((resolve) => setTimeout(resolve, 100));
  jest.restoreAllMocks();
});

describe('campaigns', () => {
  it('saves a draft, edits it, publishes it and refuses to change the promise afterwards', async () => {
    const draft = await commissionOfferService.create(input(), ACTOR);
    expect(draft).toMatchObject({ status: 'DRAFT', state: 'DRAFT', members_count: 0, waived_total: 0, published_at: null });
    const edited = await commissionOfferService.update(draft.id, input({ discount_pct: 50 }), ACTOR);
    expect(edited.discount_pct).toBe(50);
    const published = await commissionOfferService.setStatus(draft.id, 'ACTIVE', ACTOR);
    expect(published).toMatchObject({ status: 'ACTIVE', state: 'RUNNING' });
    expect(published.published_at).not.toBeNull();
    const stored = await CommissionOfferModel.findById(draft.id).lean();
    await expect(
      commissionOfferService.update(draft.id, input({ discount_pct: 40, starts_at: stored!.starts_at.toISOString() }), ACTOR)
    ).rejects.toMatchObject({ extensions: { field: 'discount_pct' } });
  });

  it('deletes a draft with its list, and only a draft', async () => {
    const host = await seedHost();
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
    await expect(commissionOfferService.remove(draft.id)).resolves.toBe(true);
    expect(await CommissionOfferMemberModel.countDocuments({ offer_id: draft.id })).toBe(0);
    const running = await runningOffer(host);
    await expect(commissionOfferService.remove(running)).rejects.toThrow('Only a draft');
  });

  it('answers NOT_FOUND for one that is gone and refuses an id that is no id', async () => {
    await expect(commissionOfferService.byId(String(new Types.ObjectId()))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(commissionOfferService.byId('nope')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('lists campaigns with how many hold and use each', async () => {
    const host = await seedHost();
    const id = await runningOffer(host);
    await podOnOffer(host);
    const page = await commissionOfferService.table({ search: 'diwali' });
    expect(page.rows.find((row) => row.id === id)).toMatchObject({ members_count: 1, members_used_count: 1, pods_count: 1 });
  });
});

describe('who a campaign is given to', () => {
  it('adds hosts, venues, groups and Marketing lists, each person once, and never somebody who is not one', async () => {
    const host = await seedHost();
    const owner = await seedHost('Owner');
    const venue = await seedVenue(owner);
    const stranger = (await UserModel.create({ auth: { email: `co-s${++seq}@x.com` }, profile: { first_name: 'Not', last_name: 'AHost' } }))._id as Types.ObjectId;
    const list = await AudienceListModel.create({ name: 'VIP', owner: 'Riya', manual_user_ids: [owner], filters: [{ field: 'email', op: 'eq', value: 'nobody@x.com', values: [] }] });
    const draft = await commissionOfferService.create(input(), ACTOR);
    const first = await commissionOfferService.addMembers(
      draft.id,
      { host_user_ids: [String(host), String(stranger), 'junk'], venue_ids: [String(venue)], audience_list_ids: [String(list._id)] },
      ACTOR
    );
    // host, the venue, and — through the list — the owner as a host. The owner's venue was already there.
    expect(first).toMatchObject({ matched: 3, added: 3 });
    const again = await commissionOfferService.addMembers(draft.id, { groups: ['ALL_HOSTS', 'ALL_VENUES'] }, ACTOR);
    expect(again.added).toBe(again.matched - 3);
  });

  it('tells new hosts from ones who have hosted', async () => {
    const fresh = await seedHost('Fresh');
    const seasoned = await seedHost('Seasoned');
    await seedPod(seasoned);
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { groups: ['NEW_HOSTS'] }, ACTOR);
    expect((await CommissionOfferMemberModel.find({ offer_id: draft.id })).map((m) => String(m.user_id))).toEqual([String(fresh)]);
    const { groups } = await offerGroups();
    expect(groups).toEqual([
      { group: 'ALL_HOSTS', count: 2 },
      { group: 'NEW_HOSTS', count: 1 },
      { group: 'EXISTING_HOSTS', count: 1 },
      { group: 'ALL_VENUES', count: 0 },
    ]);
  });

  it('leaves a host who was switched off out', async () => {
    const off = await seedHost('Off');
    await HostModel.create({ user_id: off, status: 'APPROVED', is_active: false });
    const draft = await commissionOfferService.create(input(), ACTOR);
    expect(await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(off)] }, ACTOR)).toMatchObject({ matched: 0, added: 0 });
    expect(await searchHosts('Off')).toEqual([]);
  });

  it('refuses an add that names nobody, an unknown group, and an ended campaign', async () => {
    const draft = await commissionOfferService.create(input(), ACTOR);
    await expect(commissionOfferService.addMembers(draft.id, {}, ACTOR)).rejects.toThrow('Choose the hosts');
    await expect(commissionOfferService.addMembers(draft.id, { groups: ['EVERYONE'] }, ACTOR)).rejects.toMatchObject({ extensions: { field: 'groups' } });
    await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ENDED' } });
    await expect(commissionOfferService.addMembers(draft.id, { groups: ['ALL_HOSTS'] }, ACTOR)).rejects.toThrow('has ended');
  });

  it('takes a member off, and back on with what they had used', async () => {
    const host = await seedHost();
    const id = await runningOffer(host, { pods_per_member: 3 });
    await podOnOffer(host);
    const member = await memberOf(host);
    await commissionOfferService.removeMember(String(member!._id));
    expect(await offersForNextPod({ hostUserIds: [host] })).toEqual([]);
    const result = await commissionOfferService.addMembers(id, { host_user_ids: [String(host)] }, ACTOR);
    expect(result.added).toBe(1);
    expect(await memberOf(host)).toMatchObject({ status: 'ACTIVE', pods_used: 1 });
    await expect(commissionOfferService.removeMember(String(new Types.ObjectId()))).rejects.toThrow('Member not found');
  });

  it('finds hosts and venues to add, marking the ones already on it', async () => {
    const host = await seedHost('Zubin');
    const venue = await seedVenue(host, 'Zebra Hall');
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
    expect(await searchHosts('zubin', draft.id)).toEqual([expect.objectContaining({ id: String(host), name: 'Zubin Host', already_added: true })]);
    expect(await searchVenues('zebra', draft.id)).toEqual([expect.objectContaining({ id: String(venue), detail: 'Noida · Meera', already_added: false })]);
    expect(await searchHosts('z')).toEqual([]);
    expect(await searchVenues(' z ')).toEqual([]);
  });

  it('pages members by name and says how their messages went', async () => {
    const host = await seedHost('Yamini');
    const owner = await seedHost('Owner');
    const venue = await seedVenue(owner, 'Yellow House');
    const id = await runningOffer(host);
    await commissionOfferService.addMembers(id, { venue_ids: [String(venue)] }, ACTOR);
    const all = await commissionOfferService.membersTable(id);
    expect(all.total).toBe(2);
    const byName = await commissionOfferService.membersTable(id, { search: 'yamini' });
    expect(byName.rows).toEqual([expect.objectContaining({ name: 'Yamini Host', kind: 'HOST', pods_limit: 1, email_state: 'PENDING' })]);
    const byVenue = await commissionOfferService.membersTable(id, { search: 'yellow' });
    expect(byVenue.rows).toEqual([expect.objectContaining({ venue_name: 'Yellow House', kind: 'VENUE' })]);
  });
});

describe('a pod taking its use', () => {
  it('is offered only while it runs and a use is left', async () => {
    const host = await seedHost();
    const id = await runningOffer(host);
    expect(await discountForNextPod({ hostUserIds: [host] })).toMatchObject({ HOST_COMMISSION: 100 });
    await CommissionOfferModel.updateOne({ _id: id }, { $set: { status: 'PAUSED' } });
    expect(await offersForNextPod({ hostUserIds: [host] })).toEqual([]);
    await CommissionOfferModel.updateOne({ _id: id }, { $set: { status: 'ACTIVE', starts_at: new Date(Date.now() + DAY) } });
    expect(await offersForNextPod({ hostUserIds: [host] })).toEqual([]);
    await CommissionOfferModel.updateOne({ _id: id }, { $set: { starts_at: new Date(Date.now() - DAY) } });
    await podOnOffer(host);
    expect(await offersForNextPod({ hostUserIds: [host] })).toEqual([]);
    expect(await discountForNextPod({})).toMatchObject({ PLATFORM_FEE: 0 });
  });

  it('gives the last use to one of two pods created at once, and refuses the other', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const offers = await offersForNextPod({ hostUserIds: [host] });
    const results = await Promise.allSettled([1, 2].map(() => claimOffersForPod(new Types.ObjectId(), 'Pod', offers)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason).toMatchObject({ extensions: { code: 'CONFLICT', reason: 'COMMISSION_OFFER_USED' } });
    expect(await memberOf(host)).toMatchObject({ pods_used: 1 });
    expect(await CommissionOfferUsageModel.countDocuments({ live: true })).toBe(1);
  });

  it('never counts one pod twice', async () => {
    const host = await seedHost();
    await runningOffer(host, { pods_per_member: 5 });
    const offers = await offersForNextPod({ hostUserIds: [host] });
    const pod = new Types.ObjectId();
    await claimOffersForPod(pod, 'Pod', offers);
    await expect(claimOffersForPod(pod, 'Pod', offers)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    // The refused claim hands back what it took — the first use with it, since the pod was refused.
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('gives the use back once when the pod is called off, however often it is asked', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await releaseOffersOfPod(pod._id, 'POD_CANCELLED');
    await releaseOffersQuietly(pod._id, 'POD_CANCELLED');
    expect((await memberOf(host))!.pods_used).toBe(0);
    expect(await CommissionOfferUsageModel.findOne({ pod_id: pod._id })).toMatchObject({ status: 'RELEASED', live: false, release_reason: 'POD_CANCELLED' });
    expect(await offersForNextPod({ hostUserIds: [host] })).toHaveLength(1);
  });

  it('a cancelled pod coming back takes its use again, unless it went elsewhere', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await releaseOffersOfPod(pod._id, 'POD_CANCELLED');
    await restoreCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(1);
    expect((await memberOf(host))!.pods_used).toBe(1);

    await releaseOffersOfPod(pod._id, 'POD_CANCELLED');
    await podOnOffer(host);
    await restoreCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(0);
    expect((await memberOf(host))!.pods_used).toBe(1);
  });

  it('moves with the pod: another venue’s offer joins, the old one is handed back, a free pod holds none', async () => {
    const host = await seedHost();
    const owner = await seedHost('Owner');
    const [first, second] = [await seedVenue(owner, 'First'), await seedVenue(owner, 'Second')];
    const draft = await commissionOfferService.create(input({ components: ['VENUE_COMMISSION'] }), ACTOR);
    await commissionOfferService.addMembers(draft.id, { venue_ids: [String(first), String(second)] }, ACTOR);
    await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
    const pod = await podOnOffer(host, { venue_id: first });
    expect(pod.commission_offers.map((o) => String(o.venue_id))).toEqual([String(first)]);

    pod.venue_id = second;
    await resyncCommissionOffers(pod);
    const moved = (await PodModel.findById(pod._id))!;
    expect(moved.commission_offers.map((o) => String(o.venue_id))).toEqual([String(second)]);
    expect(await CommissionOfferMemberModel.findOne({ venue_id: first })).toMatchObject({ pods_used: 0 });
    expect(await CommissionOfferMemberModel.findOne({ venue_id: second })).toMatchObject({ pods_used: 1 });

    moved.pod_type = 'FREE' as typeof moved.pod_type;
    await resyncCommissionOffers(moved);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(0);
    expect(await CommissionOfferMemberModel.findOne({ venue_id: second })).toMatchObject({ pods_used: 0 });
  });

  it('a venue joining a pod that is already free of commission keeps its use', async () => {
    const host = await seedHost();
    const venue = await seedVenue(await seedHost('Owner'));
    await runningOffer(host);
    const pod = await podOnOffer(host);
    const draft = await commissionOfferService.create(input({ components: ['VENUE_COMMISSION'] }), ACTOR);
    await commissionOfferService.addMembers(draft.id, { venue_ids: [String(venue)] }, ACTOR);
    await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
    pod.venue_id = venue;
    await resyncCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers.map((o) => o.kind)).toEqual(['HOST']);
    expect(await CommissionOfferMemberModel.findOne({ venue_id: venue })).toMatchObject({ pods_used: 0 });
  });

  it('a venue that said no hands its offer back; a settled pod keeps what it has', async () => {
    const host = await seedHost();
    const venue = await seedVenue(host);
    const draft = await commissionOfferService.create(input({ components: ['VENUE_COMMISSION'] }), ACTOR);
    await commissionOfferService.addMembers(draft.id, { venue_ids: [String(venue)] }, ACTOR);
    await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
    const pod = await podOnOffer(host, { venue_id: venue });
    pod.completed_at = new Date();
    await resyncCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(1);
    pod.completed_at = null;
    pod.venue_approval_status = 'DECLINED';
    await resyncCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(0);
  });

  it('podService.create freezes the offer on the pod and counts its use', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const created = await podService.create({
      pod_title: `Offer pod ${++seq}`,
      club_id: String(new Types.ObjectId()),
      pod_hosts_id: [String(host)],
      pod_mode: 'VIRTUAL',
      meeting_url: 'https://meet.example.com/x',
      pod_description: 'desc',
      pod_type: 'PAID',
      pod_amount: 1000,
      no_of_spots: 5,
      pod_date_time: new Date(Date.now() + 3 * DAY).toISOString(),
      pod_end_date_time: new Date(Date.now() + 3 * DAY + 3_600_000).toISOString(),
      pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
    });
    const pod = (await PodModel.findById(created.id))!;
    expect(pod.commission_offers).toEqual([expect.objectContaining({ kind: 'HOST', discount_pct: 100, name: 'Diwali zero commission' })]);
    expect((await memberOf(host))!.pods_used).toBe(1);
  });

  it('a free pod never spends a use', async () => {
    const host = await seedHost();
    await runningOffer(host);
    await podService
      .create({
        pod_title: `Free pod ${++seq}`,
        club_id: String(new Types.ObjectId()),
        pod_hosts_id: [String(host)],
        pod_mode: 'VIRTUAL',
        meeting_url: 'https://meet.example.com/x',
        pod_description: 'desc',
        pod_type: 'FREE',
        pod_amount: 0,
        no_of_spots: 5,
        pod_date_time: new Date(Date.now() + 3 * DAY).toISOString(),
        pod_end_date_time: new Date(Date.now() + 3 * DAY + 3_600_000).toISOString(),
        pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
      })
      .catch(() => undefined);
    expect((await memberOf(host))!.pods_used).toBe(0);
  });
});

describe('the money', () => {
  it('Create a Pod is quoted at the reduced rates, with what the host gains', async () => {
    const host = await seedHost();
    const before = await breakdownService.potentialPodEarnings(String(host), 500, 11);
    await runningOffer(host);
    const after = await breakdownService.potentialPodEarnings(String(host), 500, 11);
    expect(before).toMatchObject({ commission_offers: [], commission_saving: 0 });
    expect(after.commission_offers).toEqual([expect.objectContaining({ name: 'Diwali zero commission', kind: 'HOST' })]);
    expect(after.waterfall.duncit_revenue).toBe(0);
    // Everything after GST: 5000 − 762.71.
    expect(after.waterfall.host_receives).toBe(4237.29);
    expect(after.commission_saving).toBe(Math.round((4237.29 - before.waterfall.host_receives) * 100) / 100);
    // A pod that already exists is projected on its own offers, never the next one's.
    const held = await breakdownService.potentialPodEarnings(String(host), 500, 11, null, null, null, null, null, null, []);
    expect(held.waterfall.host_receives).toBe(before.waterfall.host_receives);
  });

  it('the viability guard judges a pod on the rates it will really have', async () => {
    const host = await seedHost();
    const venue = await seedVenue(host);
    // ₹100 × 9 paying seats = 900 → 762.71 after GST. A ₹700 venue leaves the host
    // nothing once Duncit's 5% fee and the club cut come off, and 62.71 without them.
    const guard = { hostUserId: String(host), podAmount: 100, noOfSpots: 10, venueId: String(venue), venueAmount: 740, commissionOnTop: false };
    await expect(breakdownService.assertViablePodEconomics(guard)).rejects.toMatchObject({ extensions: { reason: 'NO_EARNINGS' } });
    await runningOffer(host);
    await expect(breakdownService.assertViablePodEconomics(guard)).resolves.toBeUndefined();
    await expect(breakdownService.assertViablePodEconomics({ ...guard, discount: null })).rejects.toMatchObject({ extensions: { reason: 'NO_EARNINGS' } });
  });

  it('settles a pod at the reduced rates and records what it cost', async () => {
    const host = await seedHost();
    const id = await runningOffer(host);
    const standard = await seedPod(host);
    await seedPayment(standard._id, 1000);
    const plain = await computePodSettlement(String(standard._id), 0);
    expect(plain.commission_offers).toEqual([]);
    expect(plain.commission_waived.duncit_total).toBe(0);

    const pod = await podOnOffer(host);
    await seedPayment(pod._id, 1000);
    const { settlement } = await paymentReleaseService.completePod(
      { pod_id: String(pod._id), venue_bill_amount: 0, evidence_media: [{ url: 'https://x.com/party.jpg' }] },
      { id: String(host), isAdmin: false }
    );
    expect(settlement.waterfall).toMatchObject({ duncit_revenue: 0, host_receives: 847.46, club_admin_amount: 0 });
    // Exactly the Duncit lines the same pod would have paid without the offer.
    expect(settlement.commission_waived).toEqual({
      platform_fee: plain.waterfall.platform_fee_amount,
      host_commission: plain.waterfall.host_commission_amount,
      venue_commission: 0,
      club_admin: plain.waterfall.club_admin_amount,
      duncit_total: Math.round((plain.waterfall.platform_fee_amount + plain.waterfall.host_commission_amount) * 100) / 100,
    });
    const usage = (await CommissionOfferUsageModel.findOne({ pod_id: pod._id }))!;
    expect(usage).toMatchObject({
      status: 'REDEEMED',
      pod_revenue: 1000,
      host_receives: 847.46,
      waived_duncit: settlement.commission_waived.duncit_total,
      waived_club_admin: settlement.commission_waived.club_admin,
    });
    const release = (await PaymentReleaseModel.findOne({ pod_id: pod._id, kind: 'HOST_PAYMENT' }))!;
    expect(release.breakdown!.commission_offers).toHaveLength(1);
    expect(release.breakdown!.commission_waived).toMatchObject({ duncit_total: settlement.commission_waived.duncit_total });

    // The Finance breakdown of the settled pod reads the frozen figure, whatever becomes of the campaign.
    await CommissionOfferModel.updateOne({ _id: id }, { $set: { status: 'ENDED' } });
    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.commission_waived.duncit_total).toBe(settlement.commission_waived.duncit_total);
    expect(view.commission_offers).toHaveLength(1);
  });

  it('a live pod says what its offer has saved so far', async () => {
    const host = await seedHost();
    await runningOffer(host, { components: ['PLATFORM_FEE'], discount_pct: 50 });
    const pod = await podOnOffer(host);
    await seedPayment(pod._id, 1000);
    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.waterfall.platform_fee_pct).toBe(2.5);
    expect(view.commission_waived.platform_fee).toBe(21.18);
  });

  it('a pod handed to another host settles at the standard rates and gives the use back', async () => {
    const host = await seedHost();
    const other = await seedHost('Other');
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await seedPayment(pod._id, 1000);
    await PodModel.updateOne({ _id: pod._id }, { $set: { pod_hosts_id: [other] } });
    const { settlement } = await paymentReleaseService.completePod(
      { pod_id: String(pod._id), venue_bill_amount: 0, evidence_media: [{ url: 'https://x.com/party.jpg' }] },
      { id: String(other), isAdmin: false }
    );
    expect(settlement.waterfall.duncit_revenue).toBeGreaterThan(0);
    expect(await CommissionOfferUsageModel.findOne({ pod_id: pod._id })).toMatchObject({ status: 'RELEASED', release_reason: 'NOT_APPLIED' });
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('repairs a usage record a completion could not write, from the frozen release', async () => {
    const host = await seedHost();
    await runningOffer(host, { pods_per_member: 3 });
    const [settled, cancelled, manual] = [await podOnOffer(host), await podOnOffer(host), await podOnOffer(host)];
    await PodModel.updateOne({ _id: settled._id }, { $set: { completed_at: new Date() } });
    await PodModel.updateOne({ _id: manual._id }, { $set: { completed_at: new Date() } });
    await PodModel.updateOne({ _id: cancelled._id }, { $set: { deleted_at: new Date() } });
    await PaymentReleaseModel.create({
      release_id: `rel-${++seq}`,
      kind: 'HOST_PAYMENT',
      pod_id: settled._id,
      pod_title: 'Sunset Pod',
      host_user_id: host,
      beneficiary_name: 'Asha',
      beneficiary_email: 'a@x.com',
      amount_requested: 900,
      breakdown: {
        attended_total: 1000,
        commission_offers: settled.commission_offers,
        commission_waived: { platform_fee: 40, host_commission: 60, venue_commission: 0, club_admin: 20, duncit_total: 100 },
      },
      requested_at: new Date(),
    });
    expect(await reconcileSettledOffers()).toBe(3);
    expect(await CommissionOfferUsageModel.findOne({ pod_id: settled._id })).toMatchObject({ status: 'REDEEMED', waived_duncit: 100, pod_revenue: 1000, host_receives: 900 });
    expect(await CommissionOfferUsageModel.findOne({ pod_id: cancelled._id })).toMatchObject({ status: 'RELEASED', release_reason: 'POD_CANCELLED' });
    expect(await CommissionOfferUsageModel.findOne({ pod_id: manual._id })).toMatchObject({ status: 'RELEASED', release_reason: 'NOT_APPLIED' });
    expect(await reconcileSettledOffers()).toBe(0);
  });
});

describe('the dashboard', () => {
  it('counts who was given it, who used it, what is free and what Duncit did not earn', async () => {
    const [host, idle] = [await seedHost(), await seedHost('Idle')];
    const id = await runningOffer(host, { pods_per_member: 3 });
    await commissionOfferService.addMembers(id, { host_user_ids: [String(idle)] }, ACTOR);
    const reduced = await runningOffer(idle, { name: 'Half off', discount_pct: 50 });
    const pod = await podOnOffer(host);
    await podOnOffer(host);
    const gone = await podOnOffer(host);
    await releaseOffersOfPod(gone._id, 'POD_CANCELLED');
    await seedPayment(pod._id, 1000);
    const { settlement } = await paymentReleaseService.completePod(
      { pod_id: String(pod._id), venue_bill_amount: 0, evidence_media: [{ url: 'https://x.com/party.jpg' }] },
      { id: String(host), isAdmin: false }
    );
    const one = await commissionOfferStats.stats(id, 3);
    expect(one).toMatchObject({
      offers_total: 1,
      offers_running: 1,
      hosts_invited: 2,
      venues_invited: 0,
      members_invited: 2,
      members_used: 1,
      adoption_pct: 50,
      pods_total: 2,
      pods_in_progress: 1,
      pods_settled: 1,
      pods_released: 1,
      free_pods: 2,
      free_members: 1,
      reduced_pods: 0,
      pod_revenue: 1000,
      host_earned: 847.46,
      waived_duncit: settlement.commission_waived.duncit_total,
      waived_club_admin: settlement.commission_waived.club_admin,
    });
    expect(one.monthly).toHaveLength(3);
    expect(one.monthly.at(-1)).toMatchObject({ pods: 2, waived: settlement.commission_waived.duncit_total });
    expect(one.top_members).toEqual([expect.objectContaining({ name: 'Asha Host', pods: 2, waived: settlement.commission_waived.duncit_total })]);

    const all = await commissionOfferStats.stats();
    expect(all.offers_total).toBe(2);
    expect(all.campaigns.map((c) => c.offer_id)).toEqual([id, reduced]);
    await expect(commissionOfferStats.stats('nope')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('lists the pods that used it', async () => {
    const host = await seedHost('Uma');
    const id = await runningOffer(host);
    await podOnOffer(host);
    const page = await commissionOfferService.usagesTable(id, { search: 'uma' });
    expect(page.rows).toEqual([expect.objectContaining({ offer_name: 'Diwali zero commission', name: 'Uma Host', status: 'RESERVED', pod_title: 'Sunset Pod' })]);
    expect((await commissionOfferService.usagesTable(null)).total).toBe(1);
  });

  it('shows a member the offers they can still use, and nobody else’s', async () => {
    const host = await seedHost();
    const other = await seedHost('Other');
    const venue = await seedVenue(host, 'Mine');
    const id = await runningOffer(host, { pods_per_member: 2 });
    await commissionOfferService.addMembers(id, { venue_ids: [String(venue)] }, ACTOR);
    const mine = await commissionOfferService.mine(String(host));
    expect(mine).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'HOST', pods_left: 2, state: 'RUNNING' }),
        expect.objectContaining({ kind: 'VENUE', venue_name: 'Mine', pods_left: 2 }),
      ])
    );
    expect(await commissionOfferService.mine(String(other))).toEqual([]);
    expect(await commissionOfferService.mine('nope')).toEqual([]);
    await CommissionOfferModel.updateOne({ _id: id }, { $set: { status: 'ENDED' } });
    expect(await commissionOfferService.mine(String(host))).toEqual([]);
  });
});

describe('the messages', () => {
  it('tells every member once on every channel, however often it is run', async () => {
    const host = await seedHost();
    const id = await runningOffer(host, { pods_per_member: 5 });
    expect(await dispatchOfferMessages(id)).toBe(1);
    expect(await dispatchOfferMessages(id)).toBe(0);
    await runOfferMessageSweep();
    expect(notifyEvent).toHaveBeenCalledTimes(1);
    const [sent] = (notifyEvent as jest.Mock).mock.calls[0];
    expect(sent).toMatchObject({
      event: 'HOST_COMMISSION_OFFER',
      vars: { description: 'A &lt;b&gt;thank you&lt;/b&gt;' },
      skip: { email: false, whatsapp: false },
    });
    expect(sent.params).toEqual([
      'Asha Host',
      'Diwali zero commission',
      'No Duncit platform fee, host commission, venue commission and club admin cut',
      'your next 5 pods',
      expect.any(String),
      expect.any(String),
      expect.stringContaining('/create-pod'),
    ]);
    expect(notificationService.create).toHaveBeenCalledTimes(1);
    expect(await memberOf(host)).toMatchObject({ email_state: 'SENT', whatsapp_state: 'SENT', in_app_state: 'SENT' });
    expect((await memberOf(host))!.messaged_at).not.toBeNull();
  });

  it('tells an owner of several venues once, naming them all', async () => {
    const owner = await seedHost('Owner');
    const venues = [await seedVenue(owner, 'Alpha'), await seedVenue(owner, 'Beta')];
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { venue_ids: venues.map(String) }, ACTOR);
    await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
    await dispatchOfferMessages(draft.id);
    expect(notifyEvent).toHaveBeenCalledTimes(1);
    const [sent] = (notifyEvent as jest.Mock).mock.calls[0];
    expect(sent.event).toBe('VENUE_COMMISSION_OFFER');
    expect(sent.params[1]).toBe('Alpha, Beta');
    expect(await CommissionOfferMemberModel.countDocuments({ offer_id: draft.id, email_state: 'SENT' })).toBe(2);
  });

  it('keeps a failed channel for later, sends only that one again, and records an opt-out as final', async () => {
    const host = await seedHost();
    const id = await runningOffer(host);
    (notifyEvent as jest.Mock).mockResolvedValueOnce({
      wa: { status: 'FAILED', reason: 'Campaign does not exist', message_id: '' },
      mail: { accepted: ['a@x.com'], skipped: false },
    });
    await dispatchOfferMessages(id);
    expect(await memberOf(host)).toMatchObject({ email_state: 'SENT', whatsapp_state: 'FAILED', messaged_at: null, message_error: 'Campaign does not exist' });

    const member = await memberOf(host);
    (notifyEvent as jest.Mock).mockResolvedValueOnce({ wa: { status: 'SKIPPED', reason: 'Opted out', message_id: '' }, mail: null });
    await commissionOfferService.resendMessages(String(member!._id));
    await new Promise((resolve) => setTimeout(resolve, 200));
    const [, second] = (notifyEvent as jest.Mock).mock.calls.map(([sent]) => sent);
    expect(second.skip).toEqual({ email: true, whatsapp: false });
    expect(notificationService.create).toHaveBeenCalledTimes(1);
    expect(await memberOf(host)).toMatchObject({ email_state: 'SENT', whatsapp_state: 'SKIPPED' });
  });

  it('sends nothing for a draft, a paused or an ended campaign, nor on a channel switched off', async () => {
    const host = await seedHost();
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
    expect(await dispatchOfferMessages(draft.id)).toBe(0);
    const member = await memberOf(host);
    await expect(commissionOfferService.resendMessages(String(member!._id))).rejects.toThrow('Publish the offer');
    await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE', notify_whatsapp: false } });
    await dispatchOfferMessages(draft.id);
    expect((notifyEvent as jest.Mock).mock.calls[0][0].skip).toEqual({ email: false, whatsapp: true });
    expect(await memberOf(host)).toMatchObject({ email_state: 'SENT', whatsapp_state: 'SKIPPED' });
    expect(await dispatchOfferMessages('nope')).toBe(0);
  });

  it('still sends the rest when the in-app notice fails', async () => {
    const host = await seedHost();
    const id = await runningOffer(host);
    (notificationService.create as jest.Mock).mockRejectedValueOnce(new Error('push down'));
    await dispatchOfferMessages(id);
    expect(await memberOf(host)).toMatchObject({ in_app_state: 'FAILED', email_state: 'SENT', messaged_at: null });
  });
});

describe('who may do it', () => {
  const ctxOf = (roles: string[]) => makeContext({ id: ACTOR, roles });
  const { Query, Mutation } = commissionOfferAdminResolvers;

  it('lets Loyalty’s readers read and only its writers write', async () => {
    const reader = ctxOf(['FINANCE_USER']);
    await expect(Query.commissionOffersTable(null, {}, reader)).resolves.toMatchObject({ total: 0 });
    await expect(Query.commissionOfferStats(null, {}, reader)).resolves.toMatchObject({ offers_total: 0 });
    await expect(Mutation.createCommissionOffer(null, { input: input() }, reader)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    await expect(Query.commissionOfferCandidates(null, { kind: 'HOST', term: 'asha' }, reader)).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('refuses a host and an anonymous caller everything', async () => {
    const id = String(new Types.ObjectId());
    for (const ctx of [ctxOf(['HOST']), makeContext()]) {
      const calls = [
        () => Query.commissionOffersTable(null, {}, ctx),
        () => Query.commissionOffer(null, { id }, ctx),
        () => Query.commissionOfferMembersTable(null, { offer_id: id }, ctx),
        () => Query.commissionOfferUsagesTable(null, {}, ctx),
        () => Query.commissionOfferGroups(null, {}, ctx),
        () => Query.commissionOfferStats(null, {}, ctx),
        () => Mutation.updateCommissionOffer(null, { id, input: input() }, ctx),
        () => Mutation.setCommissionOfferStatus(null, { id, status: 'ACTIVE' }, ctx),
        () => Mutation.deleteCommissionOffer(null, { id }, ctx),
        () => Mutation.addCommissionOfferMembers(null, { id, input: { groups: ['ALL_HOSTS'] } }, ctx),
        () => Mutation.removeCommissionOfferMember(null, { member_id: id }, ctx),
        () => Mutation.resendCommissionOfferMessages(null, { member_id: id }, ctx),
      ];
      for (const call of calls) {
        await expect(call()).rejects.toMatchObject({ extensions: { code: expect.stringMatching(/FORBIDDEN|UNAUTHENTICATED/) } });
      }
    }
  });

  it('a writer runs a campaign end to end through the resolvers', async () => {
    const writer = ctxOf(['LOYALTY_MANAGER']);
    const host = await seedHost('Vikram');
    const created = await Mutation.createCommissionOffer(null, { input: input() }, writer);
    await Mutation.updateCommissionOffer(null, { id: created.id, input: input({ name: 'Renamed' }) }, writer);
    const added = await Mutation.addCommissionOfferMembers(null, { id: created.id, input: { host_user_ids: [String(host)] } }, writer);
    expect(added).toMatchObject({ matched: 1, added: 1, offer: { name: 'Renamed', members_count: 1 } });
    await expect(Mutation.setCommissionOfferStatus(null, { id: created.id, status: 'ACTIVE' }, writer)).resolves.toMatchObject({ state: 'RUNNING' });
    await expect(Query.commissionOffer(null, { id: created.id }, writer)).resolves.toMatchObject({ name: 'Renamed' });
    await expect(Query.commissionOfferCandidates(null, { kind: 'HOST', term: 'vikram', offer_id: created.id }, writer)).resolves.toHaveLength(1);
    await expect(Query.commissionOfferCandidates(null, { kind: 'VENUE', term: 'nothing' }, writer)).resolves.toEqual([]);
    const page = await Query.commissionOfferMembersTable(null, { offer_id: created.id }, writer);
    expect(page.total).toBe(1);
    const host_ctx = makeContext({ id: String(host), roles: ['HOST'] });
    await expect(commissionOfferResolvers.Query.myCommissionOffers(null, {}, host_ctx)).resolves.toHaveLength(1);
    await expect(commissionOfferResolvers.Query.myCommissionOffers(null, {}, makeContext())).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    await expect(Mutation.removeCommissionOfferMember(null, { member_id: page.rows[0].id }, writer)).resolves.toBe(true);
    await expect(Mutation.setCommissionOfferStatus(null, { id: created.id, status: 'ENDED' }, writer)).resolves.toMatchObject({ state: 'ENDED' });
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
});
