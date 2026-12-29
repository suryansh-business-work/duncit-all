/**
 * Commission offers when something goes wrong or somebody is gone: races, a
 * write that fails half way, a deleted account or venue, a message that does
 * not get through. Each test holds what must still be true afterwards — no use
 * lost, nobody told twice, no figure counted twice.
 */
import { Types } from 'mongoose';

jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEvent: jest.fn(), notifyEach: jest.fn(),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));

import { notifyEvent } from '@services/notify/notify.service';
import { startClusterJob, type ClusterJob } from '@utils/clusterJob';
import { logs } from '@observability/log';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { resyncCommissionOffers, restoreCommissionOffers } from '@modules/pods/pod/pod.commissionOffers';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { AudienceListModel } from '@modules/crm/marketing/audienceList.model';
import { makeContext } from '@test/harness';
import { useReplicaSet } from '@test/replica-set';
import { commissionOfferAdminResolvers } from '../../commissionOffer.admin.resolver';
import { commissionOfferService } from '../../commissionOffer.service';
import { commissionOfferStats } from '../../commissionOffer.stats';
import { offerGroups, searchHosts, searchVenues } from '../../commissionOffer.audience';
import { offersForNextPod } from '../../commissionOffer.live';
import { dispatchInBackground, dispatchOfferMessages, startCommissionOfferScheduler } from '../../commissionOffer.notify';
import { reconcileSettledOffers } from '../../commissionOffer.reconcile';
import { claimOffersForPod, reclaimOffersOfPod, releaseOffersOfPod, releaseOffersQuietly } from '../../commissionOffer.usage';
import { CommissionOfferMemberModel, CommissionOfferModel, CommissionOfferUsageModel } from '../../commissionOffer.model';
import { ACTOR, DAY, input, memberOf, next, podOnOffer, runningOffer, seedHost, seedPod, seedVenue } from './commissionOffer.seed';

// A use and its record are one transaction, which only a replica set has.
useReplicaSet();

const notify = notifyEvent as jest.Mock;
const SENT = { wa: { status: 'SENT', reason: '', message_id: 'x' }, mail: { accepted: ['a@x.com'], skipped: false } };
/** A write that matched nothing: another request got there first. */
const LOST = { modifiedCount: 0 } as never;

/** A published campaign given to venues. */
async function venueOffer(venues: readonly Types.ObjectId[], over: Record<string, unknown> = {}) {
  const draft = await commissionOfferService.create(input({ components: ['VENUE_COMMISSION'], ...over }), ACTOR);
  await commissionOfferService.addMembers(draft.id, { venue_ids: venues.map(String) }, ACTOR);
  await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
  return draft.id;
}

beforeAll(async () => {
  await Promise.all([CommissionOfferMemberModel.createIndexes(), CommissionOfferUsageModel.createIndexes()]);
});

beforeEach(() => {
  jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  notify.mockReset().mockResolvedValue(SENT);
});

afterEach(async () => {
  // Publishing and adding message in the background: let that finish inside its own test.
  await new Promise((resolve) => setTimeout(resolve, 100));
  jest.restoreAllMocks();
});

describe('who a campaign is given to', () => {
  it('reads Marketing’s lists with their size, and an empty one adds nobody', async () => {
    await seedHost();
    // A fixed list holds exactly the people stored with it: none.
    const list = await AudienceListModel.create({ name: 'Nobody yet', owner: 'Riya', mode: 'FIXED' });
    const { audience_lists } = await offerGroups();
    expect(audience_lists).toEqual([{ id: String(list._id), name: 'Nobody yet', count: 0 }]);
    const draft = await commissionOfferService.create(input(), ACTOR);
    const added = await commissionOfferService.addMembers(draft.id, { audience_list_ids: [String(list._id)] }, ACTOR);
    expect(added).toMatchObject({ matched: 0, added: 0 });
  });

  it('marks a venue that is already on the campaign, and finds one by its city', async () => {
    const venue = await seedVenue(await seedHost('Owner'), 'Quiet Courtyard');
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { venue_ids: [String(venue)] }, ACTOR);
    expect(await searchVenues('noida', draft.id)).toEqual([expect.objectContaining({ id: String(venue), already_added: true })]);
  });

  it('names a host by what is saved: one name, or none of the email', async () => {
    const host = await seedHost('Mononym');
    await UserModel.collection.updateOne({ _id: host }, { $unset: { 'profile.last_name': '', 'auth.email': '' } });
    expect(await searchHosts('mononym')).toEqual([expect.objectContaining({ id: String(host), name: 'Mononym', detail: '' })]);
  });
});

describe('what an add would reach', () => {
  it('counts the new, the ones on it already and nobody twice, and adds nobody', async () => {
    const [host, other] = [await seedHost('On it'), await seedHost('New')];
    const venue = await seedVenue(other, 'New venue');
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
    const asked = { host_user_ids: [String(host), String(other)], venue_ids: [String(venue)], groups: ['ALL_HOSTS'] };
    expect(await commissionOfferService.addPreview(draft.id, asked)).toEqual({
      matched: 3,
      already_members: 1,
      new_hosts: 1,
      new_venues: 1,
      messaged_now: false,
    });
    expect(await CommissionOfferMemberModel.countDocuments({ offer_id: draft.id })).toBe(1);
  });

  it('says they would be messaged at once on a published campaign, and not when nobody is new', async () => {
    const [host, other] = [await seedHost(), await seedHost('Other')];
    const id = await runningOffer(host);
    const writer = makeContext({ id: ACTOR, roles: ['LOYALTY_MANAGER'] });
    const preview = (ids: Types.ObjectId[]) =>
      commissionOfferAdminResolvers.Query.commissionOfferAddPreview(null, { id, input: { host_user_ids: ids.map(String) } }, writer);
    await expect(preview([host, other])).resolves.toMatchObject({ new_hosts: 1, messaged_now: true });
    await expect(preview([host])).resolves.toMatchObject({ already_members: 1, new_hosts: 0, messaged_now: false });
    const reader = makeContext({ id: ACTOR, roles: ['FINANCE_USER'] });
    await expect(
      commissionOfferAdminResolvers.Query.commissionOfferAddPreview(null, { id, input: { groups: ['ALL_HOSTS'] } }, reader)
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('a campaign two people change at once', () => {
  it('refuses the second status change with a conflict', async () => {
    const draft = await commissionOfferService.create(input(), ACTOR);
    jest.spyOn(CommissionOfferModel, 'findOneAndUpdate').mockResolvedValueOnce(null);
    await expect(commissionOfferService.setStatus(draft.id, 'ACTIVE', ACTOR)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    expect((await CommissionOfferModel.findById(draft.id))!.status).toBe('DRAFT');
  });

  it('keeps the list of a draft that was published while being deleted', async () => {
    const host = await seedHost();
    const draft = await commissionOfferService.create(input(), ACTOR);
    await commissionOfferService.addMembers(draft.id, { host_user_ids: [String(host)] }, ACTOR);
    jest.spyOn(CommissionOfferModel, 'deleteOne').mockResolvedValueOnce({ deletedCount: 0 } as never);
    await expect(commissionOfferService.remove(draft.id)).rejects.toThrow('Only a draft can be deleted');
    expect(await CommissionOfferMemberModel.countDocuments({ offer_id: draft.id })).toBe(1);
  });

  it('refuses a member id that is no id', async () => {
    await expect(commissionOfferService.removeMember('nope')).rejects.toThrow('Choose a member');
    await expect(commissionOfferService.resendMessages('nope')).rejects.toThrow('Choose a member');
  });
});

describe('somebody who is gone', () => {
  it('still lists a member whose account and venue were deleted', async () => {
    const owner = await seedHost('Gone');
    const venue = await seedVenue(owner, 'Demolished');
    const id = await venueOffer([venue], { pods_per_member: 3 });
    await podOnOffer(await seedHost('Guest host'), { venue_id: venue });
    await Promise.all([UserModel.deleteOne({ _id: owner }), VenueModel.deleteOne({ _id: venue })]);

    const { rows } = await commissionOfferService.membersTable(id);
    expect(rows).toEqual([expect.objectContaining({ kind: 'VENUE', email: '', venue_name: '', venue_id: String(venue) })]);
    const used = await commissionOfferService.usagesTable(id);
    expect(used.rows).toEqual([expect.objectContaining({ kind: 'VENUE', venue_name: '', offer_name: 'Diwali zero commission' })]);
    expect((await commissionOfferService.mine(String(owner)))[0]).toMatchObject({ kind: 'VENUE', venue_name: '' });
    const stats = await commissionOfferStats.stats(id);
    expect(stats.top_members).toEqual([expect.objectContaining({ kind: 'VENUE', venue_name: '', pods: 1 })]);
  });

  it('still lists the pods of a campaign that no longer exists, with their venue', async () => {
    const venue = await seedVenue(await seedHost('Owner'), 'Still Here');
    const id = await venueOffer([venue]);
    await podOnOffer(await seedHost(), { venue_id: venue });
    await CommissionOfferModel.deleteOne({ _id: id });
    const { rows } = await commissionOfferService.usagesTable(null);
    expect(rows).toEqual([expect.objectContaining({ offer_id: id, offer_name: '', venue_name: 'Still Here' })]);
  });
});

describe('taking and giving back a use when a write fails', () => {
  it('gives the use back when its record cannot be written, and says why', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const offers = await offersForNextPod({ hostUserIds: [host] });
    jest.spyOn(CommissionOfferUsageModel, 'create').mockRejectedValueOnce(new Error('db down') as never);
    await expect(claimOffersForPod(new Types.ObjectId(), 'Pod', offers)).rejects.toThrow('db down');
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('keeps the record when the use cannot be handed back, so the release can be done again', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    jest.spyOn(CommissionOfferMemberModel, 'updateOne').mockRejectedValueOnce(new Error('db down') as never);
    await expect(releaseOffersOfPod(pod._id, 'POD_CANCELLED')).rejects.toThrow('db down');
    expect(await CommissionOfferUsageModel.countDocuments({ pod_id: pod._id, status: 'RESERVED' })).toBe(1);

    await releaseOffersOfPod(pod._id, 'POD_CANCELLED');
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('counts one use when the same pod claims its offer twice', async () => {
    const host = await seedHost();
    await runningOffer(host, { pods_per_member: 2 });
    const offers = await offersForNextPod({ hostUserIds: [host] });
    const podId = new Types.ObjectId();
    await claimOffersForPod(podId, 'Pod', offers);
    await expect(claimOffersForPod(podId, 'Pod', offers)).rejects.toMatchObject({ extensions: { reason: 'COMMISSION_OFFER_USED' } });
    // The refused second claim frees the pod's offers, as it does for any create that is refused.
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('gives nothing back for a use another request released first', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    jest.spyOn(CommissionOfferUsageModel, 'updateOne').mockResolvedValueOnce(LOST);
    await releaseOffersOfPod(pod._id, 'POD_CANCELLED');
    expect((await memberOf(host))!.pods_used).toBe(1);
  });

  it('logs a quiet release that failed and leaves the caller running', async () => {
    const error = new Error('db down');
    jest.spyOn(CommissionOfferUsageModel, 'find').mockImplementationOnce(() => {
      throw error;
    });
    const podId = new Types.ObjectId();
    await expect(releaseOffersQuietly(podId, 'POD_CANCELLED')).resolves.toBeUndefined();
    expect(logs.server.error).toHaveBeenCalledWith('commissionOffer', 'release', { error, pod_id: String(podId), reason: 'POD_CANCELLED' });
  });

  it('a pod coming back hands the use straight back when its record is not one that was released', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await releaseOffersOfPod(pod._id, 'POD_CANCELLED');
    await CommissionOfferUsageModel.deleteMany({ pod_id: pod._id });
    await restoreCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(0);
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('a pod without an offer is restored with nothing to do', async () => {
    const pod = await seedPod(await seedHost());
    const write = jest.spyOn(PodModel, 'updateOne');
    await restoreCommissionOffers(pod);
    expect(write).not.toHaveBeenCalled();
  });

  it('drops an offer that has no record left without touching the counter', async () => {
    const host = await seedHost();
    const other = await seedHost('Other');
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await CommissionOfferUsageModel.deleteMany({ pod_id: pod._id });
    pod.pod_hosts_id = [other];
    await resyncCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(0);
    expect((await memberOf(host))!.pods_used).toBe(1);
  });

  it('a host who joins a pod as their last use goes elsewhere brings no offer', async () => {
    const joining = await seedHost('Joining');
    await runningOffer(joining);
    const pod = await seedPod(await seedHost());
    pod.pod_hosts_id = [joining];
    jest.spyOn(CommissionOfferMemberModel, 'updateOne').mockResolvedValueOnce(LOST);
    await resyncCommissionOffers(pod);
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(0);
    expect(await CommissionOfferUsageModel.countDocuments({ pod_id: pod._id })).toBe(0);
  });

  it('logs an edit whose re-check failed, and the pod keeps what it has', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    const error = new Error('db down');
    jest.spyOn(CommissionOfferMemberModel, 'find').mockImplementationOnce(() => {
      throw error;
    });
    await resyncCommissionOffers(pod);
    expect(logs.server.error).toHaveBeenCalledWith('commissionOffer', 'resync', { error, pod_id: String(pod._id) });
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(1);
  });

  it('logs a restore that failed, and the pod keeps what it has', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    const error = new Error('db down');
    jest.spyOn(CommissionOfferModel, 'findById').mockImplementationOnce(() => {
      throw error;
    });
    await restoreCommissionOffers(pod);
    expect(logs.server.error).toHaveBeenCalledWith('commissionOffer', 'restore', { error, pod_id: String(pod._id) });
    expect((await PodModel.findById(pod._id))!.commission_offers).toHaveLength(1);
  });
});

describe('repairing usage records', () => {
  const release = (pod: { _id: unknown }, host: Types.ObjectId) =>
    PaymentReleaseModel.create({
      release_id: `rel-edge-${next()}`,
      kind: 'HOST_PAYMENT',
      pod_id: pod._id,
      pod_title: 'Sunset Pod',
      host_user_id: host,
      beneficiary_name: 'Asha',
      beneficiary_email: 'a@x.com',
      amount_requested: 900,
      breakdown: { attended_total: 1000 },
      requested_at: new Date(),
    });

  it('gives the use back for a release written before offers were frozen on it', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await PodModel.updateOne({ _id: pod._id }, { $set: { completed_at: new Date() } });
    const saved = await release(pod, host);
    await PaymentReleaseModel.collection.updateOne(
      { _id: saved._id },
      { $unset: { 'breakdown.commission_offers': '', 'breakdown.commission_waived': '' } }
    );
    expect(await reconcileSettledOffers()).toBe(1);
    expect(await CommissionOfferUsageModel.findOne({ pod_id: pod._id })).toMatchObject({ status: 'RELEASED', release_reason: 'NOT_APPLIED' });
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('gives the use back for a pod that was never saved, but not while it may still be on its way', async () => {
    const host = await seedHost();
    await runningOffer(host, { pods_per_member: 3 });
    const offers = await offersForNextPod({ hostUserIds: [host] });
    const [stopped, onItsWay] = [new Types.ObjectId(), new Types.ObjectId()];
    await claimOffersForPod(stopped, 'Stopped', offers);
    await claimOffersForPod(onItsWay, 'On its way', offers);
    const saved = await podOnOffer(host);
    await CommissionOfferUsageModel.updateMany({ pod_id: { $ne: onItsWay } }, { $set: { reserved_at: new Date(Date.now() - 2 * 3_600_000) } });

    expect(await reconcileSettledOffers()).toBe(0);

    const statusOf = async (podId: unknown) => (await CommissionOfferUsageModel.findOne({ pod_id: podId }))?.status;
    expect(await CommissionOfferUsageModel.findOne({ pod_id: stopped })).toMatchObject({ status: 'RELEASED', release_reason: 'CREATE_FAILED' });
    expect([await statusOf(onItsWay), await statusOf(saved._id)]).toEqual(['RESERVED', 'RESERVED']);
    expect((await memberOf(host))!.pods_used).toBe(2);
  });

  it('goes on to the next pod when one cannot be repaired', async () => {
    const host = await seedHost();
    await runningOffer(host, { pods_per_member: 2 });
    const pods = [await podOnOffer(host), await podOnOffer(host)];
    await PodModel.updateMany({ _id: { $in: pods.map((pod) => pod._id) } }, { $set: { completed_at: new Date() } });
    const error = new Error('db down');
    jest.spyOn(PaymentReleaseModel, 'findOne').mockImplementationOnce(() => {
      throw error;
    });
    expect(await reconcileSettledOffers()).toBe(2);
    expect(logs.server.error).toHaveBeenCalledWith('commissionOffer', 'reconcile', expect.objectContaining({ error }));
    expect(await CommissionOfferUsageModel.countDocuments({ status: 'RELEASED' })).toBe(1);
    expect(await CommissionOfferUsageModel.countDocuments({ status: 'RESERVED' })).toBe(1);
  });
});

describe('the dashboard', () => {
  it('ranks equal campaigns and members by pods, and splits free pods from reduced ones', async () => {
    const [busy, quiet] = [await seedHost('Busy'), await seedHost('Quiet')];
    const first = await runningOffer(quiet, { name: 'One pod', discount_pct: 50, pods_per_member: 3 });
    const second = await runningOffer(busy, { name: 'Two pods', discount_pct: 100, pods_per_member: 3 });
    await podOnOffer(quiet);
    await podOnOffer(busy);
    await podOnOffer(busy);
    const stats = await commissionOfferStats.stats(null, 1);
    expect(stats.campaigns.map((row) => [row.offer_id, row.pods])).toEqual([
      [second, 2],
      [first, 1],
    ]);
    expect(stats.top_members.map((row) => [row.name, row.pods])).toEqual([
      ['Busy Host', 2],
      ['Quiet Host', 1],
    ]);
    expect(stats).toMatchObject({ free_pods: 2, free_members: 1, reduced_pods: 1, reduced_members: 1 });
  });

  it('counts a pod with a host’s and a venue’s offer once: one pod, one revenue, a free pod', async () => {
    const host = await seedHost();
    const venue = await seedVenue(await seedHost('Owner'), 'Shared');
    await runningOffer(host, { components: ['HOST_COMMISSION'], discount_pct: 50 });
    await venueOffer([venue]);
    const pod = await podOnOffer(host, { venue_id: venue });
    expect(pod.commission_offers.map((offer) => offer.kind).sort((a, b) => a.localeCompare(b))).toEqual(['HOST', 'VENUE']);
    await CommissionOfferUsageModel.updateMany(
      { pod_id: pod._id },
      { $set: { status: 'REDEEMED', settled_at: new Date(), pod_revenue: 1000, host_receives: 700, venue_receives: 200 } }
    );
    const stats = await commissionOfferStats.stats();
    expect(stats).toMatchObject({
      pods_total: 1,
      pods_settled: 1,
      members_used: 2,
      free_pods: 1,
      reduced_pods: 0,
      pod_revenue: 1000,
      host_earned: 700,
      venue_earned: 200,
    });
    expect(stats.top_members).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'VENUE', venue_name: 'Shared' })]));
  });
});

describe('the messages', () => {
  it('skips the email of a person with no account left, and sends the rest', async () => {
    const host = await seedHost();
    const id = await runningOffer(host, { description: '' });
    await UserModel.deleteOne({ _id: host });
    await dispatchOfferMessages(id);
    const [sent] = notify.mock.calls[0];
    expect(sent).toMatchObject({ user: null, vars: { description: 'Diwali zero commission' } });
    expect(await memberOf(host)).toMatchObject({ email_state: 'SKIPPED', whatsapp_state: 'SENT' });
  });

  it('records an email the funnel skipped, one that failed with its reason, and one that failed without', async () => {
    const hosts = [await seedHost('A'), await seedHost('B'), await seedHost('C')];
    const id = await runningOffer(hosts[0]);
    await commissionOfferService.addMembers(id, { host_user_ids: hosts.slice(1).map(String) }, ACTOR);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await CommissionOfferMemberModel.updateMany({}, { $set: { messaged_at: null, message_claimed_at: null, email_state: 'PENDING', whatsapp_state: 'PENDING' } });
    notify
      .mockReset()
      .mockResolvedValueOnce({ wa: SENT.wa, mail: { accepted: [], skipped: true } })
      .mockResolvedValueOnce({ wa: { status: 'FAILED', reason: 'No number', message_id: '' }, mail: { accepted: [], skipped: false, reason: 'Mailbox full' } })
      .mockResolvedValueOnce({ wa: { status: 'SKIPPED', reason: 'Already sent', message_id: '' }, mail: { accepted: [], skipped: false } });
    await dispatchOfferMessages(id);
    const [a, b, c] = await Promise.all(hosts.map(memberOf));
    expect(a).toMatchObject({ email_state: 'SKIPPED', whatsapp_state: 'SENT', message_error: '' });
    expect(a!.messaged_at).not.toBeNull();
    expect(b).toMatchObject({ email_state: 'FAILED', whatsapp_state: 'FAILED', message_error: 'No number · Mailbox full', messaged_at: null });
    // A WhatsApp already delivered counts as sent; an email that failed without a reason leaves none.
    expect(c).toMatchObject({ email_state: 'FAILED', whatsapp_state: 'SENT', message_error: '', messaged_at: null });
  });

  it('takes a failed send as one to try again, and goes on', async () => {
    const [first, second] = [await seedHost('First'), await seedHost('Second')];
    const id = await runningOffer(first);
    await commissionOfferService.addMembers(id, { host_user_ids: [String(second)] }, ACTOR);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await CommissionOfferMemberModel.updateMany({}, { $set: { messaged_at: null, message_claimed_at: null, message_attempts: 0 } });
    const error = new Error('funnel down');
    notify.mockReset().mockRejectedValueOnce(error).mockResolvedValue(SENT);
    expect(await dispatchOfferMessages(id)).toBe(2);
    expect(logs.server.error).toHaveBeenCalledWith('commissionOffer', 'message', { error, offer_id: id, user_id: String(first) });
    expect((await memberOf(first))!.messaged_at).toBeNull();
    expect((await memberOf(second))!.messaged_at).not.toBeNull();
  });

  it('leaves a member another sender claimed first to that sender', async () => {
    const host = await seedHost();
    const id = await runningOffer(host);
    jest.spyOn(CommissionOfferMemberModel, 'updateOne').mockResolvedValueOnce(LOST);
    expect(await dispatchOfferMessages(id)).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it('a background send that cannot even log its failure never escapes', async () => {
    jest.spyOn(CommissionOfferModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    (logs.server.error as jest.Mock).mockImplementationOnce(() => {
      throw new Error('log down');
    });
    dispatchInBackground('64b7f0c2a1e4c9d3f0a1b2c3');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(logs.server.error).toHaveBeenLastCalledWith('commissionOffer', 'dispatchInBackground', expect.objectContaining({ offer_id: '64b7f0c2a1e4c9d3f0a1b2c3' }));
  });

  it('the scheduler sends what is owed and repairs what was missed', async () => {
    const host = await seedHost();
    await runningOffer(host, { pods_per_member: 2 });
    const pod = await podOnOffer(host);
    await PodModel.updateOne({ _id: pod._id }, { $set: { deleted_at: new Date() } });
    startCommissionOfferScheduler();
    const job = (startClusterJob as jest.Mock).mock.calls.at(-1)?.[0] as ClusterJob;
    expect(job).toMatchObject({ component: 'commissionOffer', operation: 'sweep', firstDelayMs: 180_000, intervalMs: 900_000 });
    await job.run();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(await CommissionOfferUsageModel.findOne({ pod_id: pod._id })).toMatchObject({ status: 'RELEASED', release_reason: 'POD_CANCELLED' });
  });
});

it('a cancelled pod that comes back gets nothing from an offer that is gone', async () => {
  const host = await seedHost();
  await runningOffer(host, { pods_per_member: 2 });
  const { _id } = await podOnOffer(host);
  const pod = await PodModel.findById(_id).orFail();
  expect(pod.commission_offers).toHaveLength(1);
  await CommissionOfferModel.deleteMany({});
  expect(await reclaimOffersOfPod(pod as unknown as Parameters<typeof reclaimOffersOfPod>[0])).toEqual([]);
});

describe('Loyalty’s other operations through the resolvers', () => {
  it('lists groups and pods, deletes a draft and sends a member’s messages again', async () => {
    const writer = makeContext({ id: ACTOR, roles: ['LOYALTY_MANAGER'] });
    const { Query, Mutation } = commissionOfferAdminResolvers;
    const host = await seedHost();
    const id = await runningOffer(host, { ends_at: new Date(Date.now() + 5 * DAY).toISOString() });
    await podOnOffer(host);
    await expect(Query.commissionOfferGroups(null, {}, writer)).resolves.toMatchObject({ groups: expect.any(Array), audience_lists: [] });
    await expect(Query.commissionOfferUsagesTable(null, { offer_id: id }, writer)).resolves.toMatchObject({ total: 1 });
    const draft = await Mutation.createCommissionOffer(null, { input: input() }, writer);
    await expect(Mutation.deleteCommissionOffer(null, { id: draft.id }, writer)).resolves.toBe(true);
    const member = await memberOf(host);
    await expect(Mutation.resendCommissionOfferMessages(null, { member_id: String(member!._id) }, writer)).resolves.toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
