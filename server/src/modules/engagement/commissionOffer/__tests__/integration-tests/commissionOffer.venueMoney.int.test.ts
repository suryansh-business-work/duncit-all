/**
 * A venue's commission offer in the money Create a Pod, the consoles and a
 * venue read before anything settles: whatever Duncit gives up goes to the
 * venue when its commission was inside the price, and to the pod when it was on
 * top — and creating the pod either takes the offer whole or not at all.
 */
import { Types } from 'mongoose';

jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEvent: jest.fn().mockResolvedValue({ wa: { status: 'SENT', reason: '', message_id: 'x' }, mail: null }),
    notifyEach: jest.fn().mockResolvedValue(undefined),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { logs } from '@observability/log';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { breakdownService, venueSlotProjections } from '@modules/finance/finance/breakdown.service';
import { paymentReleaseService, toPub } from '@modules/finance/finance/paymentRelease.service';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podService } from '@modules/pods/pod/pod.service';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { venueOfferService } from '@modules/venues/venueOffer/venueOffer.service';
import { commissionOfferService } from '../../commissionOffer.service';
import { reconcileSettledOffers } from '../../commissionOffer.reconcile';
import { CommissionOfferMemberModel, CommissionOfferModel, CommissionOfferUsageModel } from '../../commissionOffer.model';
import { ACTOR, DAY, input, memberOf, next, podOnOffer, runningOffer, seedHost, seedPayment, seedVenue } from './commissionOffer.seed';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A running offer that takes the whole venue commission off this venue's pods. */
async function venueOffer(venue: Types.ObjectId) {
  const draft = await commissionOfferService.create(input({ components: ['VENUE_COMMISSION'], pods_per_member: 3 }), ACTOR);
  await commissionOfferService.addMembers(draft.id, { venue_ids: [String(venue)] }, ACTOR);
  await CommissionOfferModel.updateOne({ _id: draft.id }, { $set: { status: 'ACTIVE' } });
}

beforeAll(async () => {
  await Promise.all([CommissionOfferMemberModel.createIndexes(), CommissionOfferUsageModel.createIndexes()]);
});

beforeEach(() => {
  jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  jest.spyOn(venueOfferService, 'announcePlaced').mockImplementation(() => undefined as never);
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
});

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  jest.restoreAllMocks();
});

describe('the host’s preview of a venue booking', () => {
  // ₹1,000 asked for the room at 20%: the venue's ₹800 and Duncit's ₹200.
  const preview = (host: Types.ObjectId, venue: Types.ObjectId, model: string | null, venueAmount: number) =>
    breakdownService.potentialPodEarnings(
      String(host),
      500,
      11,
      String(venue),
      venueAmount,
      null,
      200,
      { spots: 6, venueAmount: venueAmount / 2, commissionOnTop: 100 },
      model ? { model, hours: 2 } : null
    );

  it.each([['an offer to the venue', 'FLAT'], ['an open slot', null]])(
    'pays the venue what Duncit gives up on %s when the commission is inside the price',
    async (_label, model) => {
      const host = await seedHost();
      const venue = await seedVenue(await seedHost('Owner'));
      const before = await preview(host, venue, model, 800);
      expect(before.waterfall).toMatchObject({ venue_receives: 800, venue_commission_amount: 200 });
      await venueOffer(venue);
      const after = await preview(host, venue, model, 800);
      expect(after.commission_offers).toEqual([expect.objectContaining({ kind: 'VENUE', venue_id: String(venue) })]);
      expect(after.waterfall).toMatchObject({
        venue_receives: 1000,
        venue_commission_amount: 0,
        // The pod pays the same ₹1,000, so the host gains nothing.
        host_receives: before.waterfall.host_receives,
      });
      expect(after.commission_saving).toBe(0);
      expect(after.minimum!.waterfall).toMatchObject({ venue_receives: 500, venue_commission_amount: 0 });
      expect(before.minimum!.waterfall).toMatchObject({ venue_receives: 400, venue_commission_amount: 100 });
    }
  );

  it('takes it off the pod’s bill when the commission is on top', async () => {
    const host = await seedHost();
    await UserModel.updateOne({ _id: host }, { $set: { 'finance.venue_commission_inclusive': false } });
    const venue = await seedVenue(await seedHost('Owner'));
    const before = await preview(host, venue, 'FLAT', 1000);
    await venueOffer(venue);
    const after = await preview(host, venue, 'FLAT', 1000);
    expect(before.waterfall).toMatchObject({ venue_receives: 1000, venue_commission_amount: 200 });
    expect(after.waterfall).toMatchObject({ venue_receives: 1000, venue_commission_amount: 0 });
    expect(after.waterfall.host_receives).toBeGreaterThan(before.waterfall.host_receives);
    expect(after.commission_saving).toBe(round2(after.waterfall.host_receives - before.waterfall.host_receives));
  });
});

describe('the consoles’ projection', () => {
  const project = (over: Record<string, unknown>) =>
    breakdownService.adminPotentialPodEarnings({ hostUserId: null, podAmount: 500, noOfSpots: 11, ...over });

  it('has the chosen host’s offer with no venue picked', async () => {
    const host = await seedHost();
    const before = await project({ hostUserId: String(host) });
    await runningOffer(host);
    const after = await project({ hostUserId: String(host) });
    expect(before.commission_offers).toEqual([]);
    expect(after.waterfall.duncit_revenue).toBe(0);
    expect(after.commission_saving).toBe(round2(after.waterfall.host_receives - before.waterfall.host_receives));
  });

  async function bookedSlot(venue: Types.ObjectId, snapshot: boolean) {
    const start = new Date(Date.now() + 3 * DAY);
    const owner = (await VenueModel.findById(venue).lean())!.owner_user_id;
    return VenueSlotModel.create({
      venue_id: venue,
      owner_user_id: owner,
      start_at: start,
      end_at: new Date(start.getTime() + 2 * 3_600_000),
      price: 1000,
      status: snapshot ? 'BOOKED' : 'AVAILABLE',
      ...(snapshot
        ? {
            price_snapshot: {
              model: 'FLAT',
              rate: 1000,
              pax: 11,
              date: start.toISOString().slice(0, 10),
              base: 1000,
              gst_pct: 0,
              quoted_price: 1000,
              venue_price: 800,
              venue_payout: 800,
              platform_fee_pct: 20,
              platform_fee: 200,
              total: 1000,
              gst_inclusive: true,
              commission_inclusive: true,
              confirmed_at: new Date(),
            },
          }
        : {}),
    });
  }

  it.each([['a booking whose price was agreed', true], ['an open slot', false]])('shows the venue’s offer on %s', async (_label, snapshot) => {
    const venue = await seedVenue(await seedHost('Owner'));
    const slot = await bookedSlot(venue, snapshot);
    const booking = { venueId: String(venue), venueSlotId: String(slot._id) };
    const before = await project(booking);
    expect(before.waterfall).toMatchObject({ venue_receives: 800, venue_commission_amount: 200 });
    await venueOffer(venue);
    const after = await project(booking);
    expect(after.waterfall).toMatchObject({ venue_receives: 1000, venue_commission_amount: 0 });
    expect(after.commission_offers).toEqual([expect.objectContaining({ kind: 'VENUE' })]);
  });

  it('prices every slot a venue could answer with at its offer', async () => {
    const venue = await seedVenue(await seedHost('Owner'));
    const ask = { hostUserId: null, venueId: String(venue), podAmount: 500, noOfSpots: 11, slotPrices: [1000, 90_000] };
    const before = await venueSlotProjections(ask);
    await venueOffer(venue);
    const after = await venueSlotProjections(ask);
    expect(before.map((row) => row.venue_commission_pct)).toEqual([20, 20]);
    expect(after.map((row) => row.venue_commission_pct)).toEqual([0, 0]);
    expect(after[0].venue_receives).toBeGreaterThan(before[0].venue_receives);
    expect(after.map((row) => row.viable)).toEqual([true, false]);
  });
});

describe('creating a pod on an offer', () => {
  const podInput = (host: Types.ObjectId, over: Record<string, unknown> = {}) => ({
    pod_title: `Offer pod ${next()}`,
    club_id: String(new Types.ObjectId()),
    pod_hosts_id: [String(host)],
    pod_mode: 'VIRTUAL',
    meeting_url: 'https://meet.example.com/x',
    pod_description: 'desc',
    pod_type: 'PAID',
    pod_amount: 1000,
    no_of_spots: 12,
    pod_date_time: new Date(Date.now() + 3 * DAY).toISOString(),
    pod_end_date_time: new Date(Date.now() + 3 * DAY + 3_600_000).toISOString(),
    pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
    ...over,
  });
  /** 6–8 pm, three days ahead, in the venue's own time. */
  const evening = (hhmm: string) =>
    new Date(`${new Date(Date.now() + 3 * DAY).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T${hhmm}:00+05:30`).toISOString();
  const atVenue = (venue: Types.ObjectId) => ({
    pod_mode: 'PHYSICAL',
    venue_id: String(venue),
    venue_offer: { start_at: evening('18:00'), end_at: evening('20:00'), space_label: '', model: 'FLAT', rate: 1000, offerings: ['Projector'], note: '' },
  });
  async function openVenue() {
    const venue = await seedVenue(await seedHost('Owner'), 'Sky Deck');
    await VenueModel.updateOne({ _id: venue }, { $set: { capacity: 30, 'settings.offers': { min_guests: 6, response_hours: 12 } } });
    return venue;
  }

  it('freezes the venue’s offer on a pod that asks the venue, and puts the ask to it', async () => {
    const venue = await openVenue();
    await venueOffer(venue);
    const created = await podService.create(podInput(await seedHost(), atVenue(venue)));
    const pod = (await PodModel.findById(created.id))!;
    expect(pod.commission_offers.map((offer) => [offer.kind, String(offer.venue_id)])).toEqual([['VENUE', String(venue)]]);
    expect(await VenueSlotModel.findById(pod.venue_slot_id)).toMatchObject({ status: 'PENDING', booked_by_pod_id: pod._id });
    expect(await CommissionOfferMemberModel.findOne({ venue_id: venue })).toMatchObject({ pods_used: 1 });
  });

  it('frees the offer when the venue’s slot is lost and the pod goes with it', async () => {
    const venue = await openVenue();
    await venueOffer(venue);
    jest.spyOn(venueOfferService, 'place').mockRejectedValueOnce(new Error('taken'));
    await expect(podService.create(podInput(await seedHost(), atVenue(venue)))).rejects.toThrow('taken');
    expect(await PodModel.countDocuments({ venue_id: venue })).toBe(0);
    expect(await CommissionOfferMemberModel.findOne({ venue_id: venue })).toMatchObject({ pods_used: 0 });
  });

  it('keeps the offer with a pod that was saved although the booking answered late', async () => {
    const venue = await openVenue();
    await venueOffer(venue);
    // Creating writes the pod without save(); this is the save after the venue was asked.
    jest.spyOn(PodModel.prototype, 'save').mockRejectedValueOnce(new Error('db down'));
    await expect(podService.create(podInput(await seedHost(), atVenue(venue)))).rejects.toThrow('db down');
    const pod = (await PodModel.findOne({ venue_id: venue }).setOptions({ includeDeleted: true }))!;
    expect(pod.commission_offers).toHaveLength(1);
    expect(await CommissionOfferMemberModel.findOne({ venue_id: venue })).toMatchObject({ pods_used: 1 });
  });

  it('refuses the pod when its last use was just taken, and writes nothing', async () => {
    const host = await seedHost();
    await runningOffer(host);
    jest.spyOn(CommissionOfferMemberModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    await expect(podService.create(podInput(host))).rejects.toMatchObject({ extensions: { reason: 'COMMISSION_OFFER_USED' } });
    expect(await PodModel.countDocuments({ pod_hosts_id: host })).toBe(0);
    expect((await memberOf(host))!.pods_used).toBe(0);
  });

  it('frees the offer when the pod itself cannot be written', async () => {
    const host = await seedHost();
    await runningOffer(host);
    jest.spyOn(PodModel, 'create').mockRejectedValueOnce(new Error('db down') as never);
    await expect(podService.create(podInput(host))).rejects.toThrow('db down');
    expect((await memberOf(host))!.pods_used).toBe(0);
    expect(await CommissionOfferUsageModel.findOne({ user_id: host })).toMatchObject({ status: 'RELEASED', release_reason: 'CREATE_FAILED' });
  });

  it('refuses a resubmitted pod with no spots recorded, rather than pricing it on nothing', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host, {
      pod_amount: 500,
      is_active: false,
      venue_approval_status: 'DECLINED',
      pod_date_time: new Date(Date.now() + 3 * DAY),
      pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
    });
    await PodModel.collection.updateOne({ _id: pod._id }, { $set: { no_of_spots: null } });
    await expect(
      podService.hostResubmit(String(pod._id), String(host), {
        pod_mode: 'VIRTUAL',
        meeting_url: 'https://meet.example.com/x',
        pod_end_date_time: new Date(Date.now() + 3 * DAY + 3_600_000).toISOString(),
      })
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect((await PodModel.findById(pod._id))!.venue_approval_status).toBe('DECLINED');
  });
});

describe('a completion that could not record the offer', () => {
  it('pays out all the same, logs it, and the repair job writes the record from the release', async () => {
    const host = await seedHost();
    await runningOffer(host);
    const pod = await podOnOffer(host);
    await seedPayment(pod._id, 1000);
    const error = new Error('db down');
    jest.spyOn(CommissionOfferUsageModel, 'updateOne').mockRejectedValueOnce(error as never);
    const { settlement } = await paymentReleaseService.completePod(
      { pod_id: String(pod._id), venue_bill_amount: 0, evidence_media: [{ url: 'https://x.com/party.jpg' }] },
      { id: String(host), isAdmin: false }
    );
    expect(logs.server.error).toHaveBeenCalledWith('commissionOffer', 'settle', { error, pod_id: String(pod._id) });
    expect(await CommissionOfferUsageModel.findOne({ pod_id: pod._id })).toMatchObject({ status: 'RESERVED' });
    expect(await reconcileSettledOffers()).toBe(1);
    expect(await CommissionOfferUsageModel.findOne({ pod_id: pod._id })).toMatchObject({
      status: 'REDEEMED',
      waived_duncit: settlement.commission_waived.duncit_total,
      pod_revenue: 1000,
    });
  });

  it('reads a release from before offers existed as one without any', async () => {
    const host = await seedHost();
    const saved = await PaymentReleaseModel.create({
      release_id: `rel-old-${next()}`,
      kind: 'HOST_PAYMENT',
      pod_id: new Types.ObjectId(),
      pod_title: 'Old pod',
      host_user_id: host,
      beneficiary_name: 'Asha',
      beneficiary_email: 'a@x.com',
      amount_requested: 900,
      breakdown: { attended_total: 1000 },
      requested_at: new Date(),
    });
    saved.breakdown!.commission_offers = undefined;
    expect(toPub(saved).breakdown).toMatchObject({ commission_offers: [], commission_waived: null });
  });
});
