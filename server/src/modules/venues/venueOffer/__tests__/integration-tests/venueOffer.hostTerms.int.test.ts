/**
 * The host's own terms in a venue booking, against the database. While the
 * venue chat is open the host may change the ticket and the fewest paid guests
 * the pod runs with, beside a counter-back or an accept, and each move is held
 * to the ₹0 floor at that minimum (HOST_PAYOUT_NOT_POSITIVE). The previews say
 * what each side takes home, each side only its own. And a venue that takes
 * offers meeting its minimums by itself (auto-accept) confirms a Create Pod
 * offer at once, with the contract written and both sides told.
 */
import { Types } from 'mongoose';
import { venueOfferService } from '../../venueOffer.service';
import { venueOfferResolvers } from '../../venueOffer.resolver';
import { VenueSlotModel } from '../../../venueSlot/venueSlot.model';
import { VenueModel } from '../../../venue/venue.model';
import { loadTermsPod, savePodTerms } from '../../venueOffer.hostTerms';
import { hostTermsForOffer } from '@modules/pods/pod/pod.venueTerms';
import { resolveVenueOfferForCreate, type ResolvedVenueOffer } from '@modules/pods/pod/pod.venue';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podService } from '@modules/pods/pod/pod.service';
import { podResolvers } from '@modules/pods/pod/pod.resolver';
import { UserModel } from '@modules/access/user/user.model';
import * as email from '@services/email/email.service';
import type { VenueAgreement } from '../../venueOffer.types';
import {
  eventually,
  lineFor,
  loadSlot,
  placeOffer,
  request,
  seedWorld,
  stubOfferMessages,
  type OfferMessages,
  type World,
} from './offerWorld.fixture';

let messages: OfferMessages;

beforeEach(() => {
  messages = stubOfferMessages();
  jest.spyOn(email, 'sendEmail').mockResolvedValue({ status: 'SENT' } as never);
});

afterEach(async () => {
  // A move's messages go out after it returns: let them land before the next test's world.
  await new Promise((resolve) => setTimeout(resolve, 100));
  jest.restoreAllMocks();
});

/** The host's offer, countered by the venue at ₹600 a guest for at least 6. */
async function countered(): Promise<{ w: World; slotId: string }> {
  const w = await seedWorld();
  const slotId = await placeOffer(messages, w);
  await venueOfferService.counter(w.ownerId, slotId, { model: 'PER_GUEST', rate: 600, min_guests: 6 }, '', 1);
  return { w, slotId };
}

const podTerms = async (podId: string) => PodModel.findById(podId).select('pod_amount min_paid_guests venue_approval_status').lean();

describe('the host accepts the venue’s counter', () => {
  it('on a new ticket and minimum: both are written and the contract carries them', async () => {
    const { w } = await countered();

    const view = await venueOfferService.hostAccept(w.hostId, w.podId, 2, { ticket_price: 1800, min_paid_guests: 8 });

    expect(view.status).toBe('ACCEPTED');
    expect(await podTerms(w.podId)).toMatchObject({ pod_amount: 1800, min_paid_guests: 8, venue_approval_status: 'APPROVED' });
    expect((await PodModel.findById(w.podId).lean())?.venue_agreement).toMatchObject({
      closed_by: 'HOST',
      rate: 600,
      ticket_price: 1800,
      min_paid_guests: 8,
      confirm_at_paid_guests: 8,
    });
  });

  it('refused when the host would take home nothing at the minimum: nothing changes', async () => {
    const { w, slotId } = await countered();

    await expect(venueOfferService.hostAccept(w.hostId, w.podId, 2, { min_paid_guests: 1 })).rejects.toMatchObject({
      extensions: { reason: 'HOST_PAYOUT_NOT_POSITIVE', paid_guests: 1 },
    });

    expect(await podTerms(w.podId)).toMatchObject({ pod_amount: 1500, min_paid_guests: null, venue_approval_status: 'PENDING' });
    expect(await loadSlot(slotId)).toMatchObject({ status: 'PENDING', offer: { status: 'COUNTERED' } });
  });

  it('the preview says what the host takes home, or why the accept would be refused', async () => {
    const { w } = await countered();

    const ok = await venueOfferService.hostAcceptPreview(w.hostId, w.podId, { min_paid_guests: 8 });
    expect(ok).toMatchObject({ ok: true, message: null, reason: null, payout: { side: 'HOST', min: { paid_guests: 8 }, max: { paid_guests: 19 } } });
    expect(ok.payout!.min.amount).toBeGreaterThan(0);
    expect(ok.payout!.max.amount).toBeGreaterThan(ok.payout!.min.amount);

    const refused = await venueOfferService.hostAcceptPreview(w.hostId, w.podId, { min_paid_guests: 1 });
    expect(refused).toMatchObject({ ok: false, reason: 'HOST_PAYOUT_NOT_POSITIVE', payout: null });
    // A preview never writes.
    expect(await podTerms(w.podId)).toMatchObject({ pod_amount: 1500, min_paid_guests: null });
  });

  it('a preview that fails for a reason that is not a refusal throws', async () => {
    const { w } = await countered();
    jest.spyOn(PodModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    await expect(venueOfferService.hostAcceptPreview(w.hostId, w.podId)).rejects.toThrow('db down');
  });
});

describe('the host counters back', () => {
  it('on a new ticket and minimum: written once the counter lands', async () => {
    const { w, slotId } = await countered();

    await venueOfferService.hostCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 550, min_guests: 6 }, '', 2, {
      ticket_price: 1600,
      min_paid_guests: 6,
    });

    expect(await podTerms(w.podId)).toMatchObject({ pod_amount: 1600, min_paid_guests: 6, venue_approval_status: 'PENDING' });
    expect(await loadSlot(slotId)).toMatchObject({ offer: { status: 'SENT', round: 3, rate: 550 } });
  });

  it('refused at a loss: neither the counter nor the pod’s terms land', async () => {
    const { w, slotId } = await countered();

    await expect(
      venueOfferService.hostCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 550, min_guests: 6 }, '', 2, { min_paid_guests: 1 })
    ).rejects.toMatchObject({ extensions: { reason: 'HOST_PAYOUT_NOT_POSITIVE' } });

    expect(await loadSlot(slotId)).toMatchObject({ offer: { status: 'COUNTERED', round: 2 } });
    expect(await podTerms(w.podId)).toMatchObject({ min_paid_guests: null });
  });

  it('the preview carries the host’s payout on the counter they are about to send', async () => {
    const { w } = await countered();
    const preview = await venueOfferService.hostCounterPreview(w.hostId, w.podId, { model: 'PER_GUEST', rate: 550, min_guests: 6 }, { ticket_price: 1900 });
    expect(preview).toMatchObject({ ok: true, payout: { side: 'HOST', min: { paid_guests: 5 }, max: { paid_guests: 19 } } });
  });
});

describe('the venue’s side', () => {
  it('the venue’s counter preview shows the venue’s own payout, never the host’s', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    const preview = await venueOfferService.counterPreview(w.ownerId, slotId, { model: 'PER_GUEST', rate: 600, min_guests: 8 });
    expect(preview).toMatchObject({ ok: true, payout: { side: 'VENUE', min: { paid_guests: 7 }, max: { paid_guests: 19 } } });
    expect(preview.payout!.min.amount).toBeGreaterThan(0);
  });

  it('a free pod has no payout to show', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await PodModel.updateOne({ _id: w.podId }, { $set: { pod_type: 'FREE', pod_amount: 0 } });
    const preview = await venueOfferService.counterPreview(w.ownerId, slotId, { model: 'PER_GUEST', rate: 600 });
    expect(preview).toMatchObject({ ok: true, payout: null });
  });

  it('a hold no longer pointing at its pod previews with no payout', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await VenueSlotModel.collection.updateOne({ _id: new Types.ObjectId(slotId) }, { $set: { booked_by_pod_id: null, decided_pod_id: null } });
    const preview = await venueOfferService.counterPreview(w.ownerId, slotId, { model: 'PER_GUEST', rate: 600 });
    expect(preview).toMatchObject({ ok: true, payout: null });
  });
});

describe('writing the pod’s terms', () => {
  it('writes nothing when nothing changed, and refuses once the pod is live', async () => {
    const w = await seedWorld();
    await expect(savePodTerms(w.podId, {})).resolves.toBeUndefined();
    await PodModel.updateOne({ _id: w.podId }, { $set: { venue_approval_status: 'APPROVED' } });
    await expect(savePodTerms(w.podId, { pod_amount: 900 })).rejects.toMatchObject({
      message: 'The ticket price and guests can only change before the pod is live',
      extensions: { reason: 'POD_TERMS_LOCKED' },
    });
    expect(await podTerms(w.podId)).toMatchObject({ pod_amount: 1500 });
  });
});

describe('Create Pod’s payout preview', () => {
  it('shows the host what they take home at their minimum and full', async () => {
    const w = await seedWorld();
    const preview = await venueOfferService.preview(w.venueId, request(), undefined, {
      hostTerms: true,
      hostUserId: w.hostId,
      podTerms: { ticket_price: 1500, min_paid_guests: 8, pod_type: 'PAID' },
    });
    expect(preview).toMatchObject({ ok: true, payout: { side: 'HOST', min: { paid_guests: 8 }, max: { paid_guests: 19 } } });
  });

  it('prices for the host staff name, and without a minimum from the venue’s own', async () => {
    const w = await seedWorld();
    const preview = await venueOfferService.preview(w.venueId, request(), undefined, {
      payoutHostId: w.hostId,
      podTerms: { ticket_price: 1500 },
    });
    expect(preview).toMatchObject({ ok: true, payout: { side: 'HOST', min: { paid_guests: 5 } } });
    const nobody = await venueOfferService.preview(w.venueId, request(), undefined, { podTerms: { ticket_price: 1500, min_paid_guests: null } });
    expect(nobody).toMatchObject({ ok: true, payout: { side: 'HOST' } });
  });

  it('no payout without pod terms, a ticket, or for a free pod', async () => {
    const w = await seedWorld();
    for (const podTerms of [undefined, { ticket_price: 0 }, { ticket_price: 1500, pod_type: 'FREE' }]) {
      expect(await venueOfferService.preview(w.venueId, request(), undefined, { podTerms })).toMatchObject({ ok: true, payout: null });
    }
  });
});

describe('a venue that accepts offers meeting its minimums by itself', () => {
  async function autoAcceptingWorld(on = true) {
    const w = await seedWorld();
    await VenueModel.updateOne(
      { _id: w.venueId },
      { $set: { 'settings.offers.auto_accept': on, 'settings.offers.min_business': [{ model: 'PER_GUEST', amount: 400 }] } }
    );
    return w;
  }

  it('confirms the offer at once, posts the offer and the acceptance, and tells both sides', async () => {
    const w = await autoAcceptingWorld();
    const slot = await venueOfferService.place(w.podId, w.venueId, request(), false, { autoAccept: true, hostUserId: w.hostId });
    expect(slot).toMatchObject({ status: 'BOOKED', offer: { status: 'ACCEPTED' } });

    await PodModel.updateOne({ _id: w.podId }, { $set: { venue_slot_id: slot._id } });
    venueOfferService.announcePlaced(slot);
    await eventually(async () => {
      expect(await lineFor(w.podId, 'OFFER', 1)).toMatchObject({ side: 'HOST' });
      expect(await lineFor(w.podId, 'ACCEPTED', 1)).toMatchObject({ side: 'VENUE' });
    });
    await eventually(() => {
      expect(messages.inApp).toHaveBeenCalledWith(expect.objectContaining({ title: 'Offer accepted automatically', target_user_ids: [w.ownerId] }));
      expect(messages.inApp).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'The venue accepted your offer — your pod is live', target_user_ids: [w.hostId] })
      );
    });
  });

  it('a venue that turned it off a moment ago is never committed: CONFLICT, nothing held', async () => {
    const w = await autoAcceptingWorld(false);
    await expect(venueOfferService.place(w.podId, w.venueId, request(), false, { autoAccept: true })).rejects.toMatchObject({
      extensions: { code: 'CONFLICT', reason: 'AUTO_ACCEPT_CHANGED' },
    });
    expect(await VenueSlotModel.countDocuments({ booked_by_pod_id: w.podId })).toBe(0);
  });

  it('an announcement for a hold no longer pointing at a pod says nothing', async () => {
    const w = await autoAcceptingWorld();
    const slot = await venueOfferService.place(w.podId, w.venueId, request(), false, { autoAccept: true });
    slot.booked_by_pod_id = null;
    slot.decided_pod_id = null;
    venueOfferService.announcePlaced(slot);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(messages.inApp).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Offer accepted automatically' }));
  });

  it('Create Pod at such a venue makes the pod live with the contract written, auto-accepted', async () => {
    const w = await autoAcceptingWorld();
    const host = await UserModel.findById(w.hostId).lean();
    const start = request().start_at;
    const created = await podService.create({
      pod_title: 'Sunset Jam',
      club_id: String(new Types.ObjectId()),
      pod_hosts_id: [w.hostId],
      pod_mode: 'PHYSICAL',
      pod_description: 'An evening of acoustic music',
      pod_type: 'PAID',
      pod_amount: 1500,
      no_of_spots: 20,
      min_paid_guests: 8,
      pod_date_time: start,
      pod_end_date_time: request().end_at,
      pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
      venue_id: w.venueId,
      venue_offer: { ...request(), pax: undefined, min_guests: undefined },
    } as never);

    const pod = await PodModel.findById(created.id).lean();
    expect(pod).toMatchObject({ venue_approval_status: 'APPROVED', is_active: true, min_paid_guests: 8 });
    expect(await VenueSlotModel.findById(pod?.venue_slot_id).lean()).toMatchObject({ status: 'BOOKED', offer: { status: 'ACCEPTED' } });
    expect(pod?.venue_agreement).toMatchObject({ closed_by: 'VENUE', auto_accepted: true, min_paid_guests: 8, ticket_price: 1500 });
    expect(host).toBeTruthy();
  });

  it('Create Pod refuses a minimum that leaves the host nothing, and creates no pod', async () => {
    const w = await autoAcceptingWorld();
    await expect(
      podService.create({
        pod_title: 'Sunset Jam',
        club_id: String(new Types.ObjectId()),
        pod_hosts_id: [w.hostId],
        pod_mode: 'PHYSICAL',
        pod_description: 'An evening of acoustic music',
        pod_type: 'PAID',
        pod_amount: 1500,
        no_of_spots: 20,
        min_paid_guests: 1,
        pod_date_time: request().start_at,
        pod_end_date_time: request().end_at,
        pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
        venue_id: w.venueId,
        venue_offer: request(),
      } as never)
    ).rejects.toMatchObject({ extensions: { reason: 'HOST_PAYOUT_NOT_POSITIVE' } });
    expect(await PodModel.countDocuments({ pod_title: 'Sunset Jam' })).toBe(0);
  });
});

describe('reading the terms and the contract', () => {
  const ctxFor = (userId: string | null) => ({ user: userId ? { id: userId } : null }) as never;

  it('an offer carries the pod’s ticket, minimum and the reader’s side of the contract', async () => {
    const w = await seedWorld();
    await PodModel.updateOne({ _id: w.podId }, { $set: { min_paid_guests: 8 } });
    const slotId = await placeOffer(messages, w);
    const offer = venueOfferResolvers.VenueBookingOffer;
    const ctx = ctxFor(w.hostId);

    expect(await offer.ticket_price({ pod_id: w.podId }, {}, ctx)).toBe(1500);
    expect(await offer.min_paid_guests({ pod_id: w.podId }, {}, ctx)).toBe(8);
    expect(await offer.agreement({ pod_id: w.podId }, {}, ctx)).toBeNull();
    expect(await offer.ticket_price({ pod_id: null }, {}, ctx)).toBeNull();
    expect(await offer.min_paid_guests({ pod_id: 'nope' }, {}, ctx)).toBeNull();

    await (await import('../../../venueSlot/venueSlot.service')).venueSlotService.approveRequest(w.ownerId, slotId, 1);
    const fresh = ctxFor(w.ownerId);
    expect(await offer.agreement({ pod_id: w.podId }, {}, fresh)).toMatchObject({ side: 'VENUE' });
  });

  it('a pod reads its contract for its host and the venue’s owner, and for no one else', async () => {
    const w = await seedWorld();
    const record = { agreement_no: 'AGR-1', venue_owner_user_id: w.ownerId, agreed_at: new Date(), booking_cutoff_at: null } as unknown as VenueAgreement;
    const parent = { id: w.podId, pod_hosts_id: [w.hostId], venue_agreement: record };
    const read = podResolvers.Pod.my_venue_agreement;

    expect(await read(parent, {}, ctxFor(w.hostId))).toMatchObject({ side: 'HOST', agreement_no: 'AGR-1' });
    expect(await read(parent, {}, ctxFor(w.ownerId))).toMatchObject({ side: 'VENUE' });
    expect(await read(parent, {}, ctxFor(String(new Types.ObjectId())))).toBeNull();
    expect(await read(parent, {}, ctxFor(null))).toBeNull();
    expect(await read({ ...parent, venue_agreement: null }, {}, ctxFor(w.hostId))).toBeNull();
    expect(await read({ ...parent, id: undefined }, {}, ctxFor(w.hostId))).toBeNull();
  });
});

describe('edges of the host’s terms', () => {
  it('a paid pod whose ticket is not set yet is held to nothing and previews no payout', async () => {
    const { w } = await countered();
    await PodModel.updateOne({ _id: w.podId }, { $set: { pod_amount: 0 } });
    await expect(venueOfferService.hostAcceptPreview(w.hostId, w.podId)).resolves.toMatchObject({ ok: true, payout: null });
  });

  it('the pod a negotiation is for must exist', async () => {
    await expect(loadTermsPod('not-an-id')).rejects.toMatchObject({ message: 'Pod not found', extensions: { code: 'NOT_FOUND' } });
    await expect(loadTermsPod(String(new Types.ObjectId()))).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('Create Pod at a venue that answers offers itself leaves the pod waiting on the venue, with no contract yet', async () => {
    const w = await seedWorld();
    const created = await podService.create({
      pod_title: 'Sunset Jam',
      club_id: String(new Types.ObjectId()),
      pod_hosts_id: [w.hostId],
      pod_mode: 'PHYSICAL',
      pod_description: 'An evening of acoustic music',
      pod_type: 'PAID',
      pod_amount: 1500,
      no_of_spots: 20,
      min_paid_guests: 8,
      pod_date_time: request().start_at,
      pod_end_date_time: request().end_at,
      pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
      venue_id: w.venueId,
      venue_offer: request(),
    } as never);
    const pod = await PodModel.findById(created.id).lean();
    expect(pod).toMatchObject({ venue_approval_status: 'PENDING', min_paid_guests: 8 });
    expect(pod?.venue_agreement ?? null).toBeNull();
  });

  it('Create Pod with no minimum (an older build) still gets a booking cutoff: the venue’s own minimum, the one its least payout was shown at', async () => {
    const w = await seedWorld();
    const created = await podService.create({
      pod_title: 'Sunset Jam',
      club_id: String(new Types.ObjectId()),
      pod_hosts_id: [w.hostId],
      pod_mode: 'PHYSICAL',
      pod_description: 'An evening of acoustic music',
      pod_type: 'PAID',
      pod_amount: 1500,
      no_of_spots: 20,
      pod_date_time: request().start_at,
      pod_end_date_time: request().end_at,
      pod_images_and_videos: [{ url: 'https://cdn.example.com/pod.jpg', type: 'IMAGE' }],
      venue_id: w.venueId,
      venue_offer: request(),
    } as never);
    const pod = await PodModel.findById(created.id).lean();
    // The venue is paid for at least 6 people: 5 paid guests and the host.
    expect(pod).toMatchObject({ venue_approval_status: 'PENDING', min_paid_guests: 5 });

    const { venueSlotService } = await import('../../../venueSlot/venueSlot.service');
    await venueSlotService.approveRequest(w.ownerId, String(pod?.venue_slot_id), 1);
    const agreed = (await PodModel.findById(created.id).select('venue_agreement').lean())?.venue_agreement;
    expect(agreed).toMatchObject({ min_paid_guests: 5, confirm_at_paid_guests: 5 });
    // The cutoff that cancels the pod below that minimum is set, so the least payout is the one that holds.
    expect(agreed?.booking_cutoff_at).toBeInstanceOf(Date);
  });

  it('a venue with no offer settings at all takes no offer by itself', async () => {
    const w = await seedWorld();
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(w.venueId) }, { $unset: { settings: '' } });
    const resolved = await resolveVenueOfferForCreate(
      { venue_id: w.venueId, no_of_spots: 20, pod_hosts_id: [w.hostId], pod_type: 'PAID', venue_offer: request() } as never,
      'PHYSICAL'
    );
    expect(resolved?.autoAccepted).toBe(false);
  });

  describe('the minimum Create Pod stores', () => {
    const priced = (over: Partial<ResolvedVenueOffer> = {}): ResolvedVenueOffer =>
      ({
        request: request(),
        quote: { total: 3300, venue_payout: 3000, pax: 20 },
        own: false,
        priced: { charges: null, min_guests: 6, start: new Date(request().start_at), end: new Date(request().end_at) },
        ...over,
      }) as unknown as ResolvedVenueOffer;
    const discount = {} as never;

    it('none without an offer, at the host’s own venue, an unpriced offer or no venue', async () => {
      const w = await seedWorld();
      const input = { pod_type: 'PAID', pod_amount: 1500, no_of_spots: 20, min_paid_guests: 8 };
      await expect(hostTermsForOffer(input, null, w.venueId, discount)).resolves.toBeNull();
      await expect(hostTermsForOffer(input, priced({ own: true }), w.venueId, discount)).resolves.toBeNull();
      await expect(hostTermsForOffer(input, priced({ priced: undefined }), w.venueId, discount)).resolves.toBeNull();
      await expect(hostTermsForOffer(input, priced(), null, discount)).resolves.toBeNull();
    });

    it('a free pod, a free venue or no ticket keeps the minimum with no payout to hold', async () => {
      const w = await seedWorld();
      await expect(hostTermsForOffer({ pod_type: 'FREE', no_of_spots: 20, min_paid_guests: 4 }, priced(), w.venueId, discount)).resolves.toBe(4);
      await expect(
        hostTermsForOffer({ pod_type: 'PAID', pod_amount: 1500, no_of_spots: 20, min_paid_guests: 4 }, priced({ request: request({ model: 'FREE', rate: 0 }) }), w.venueId, discount)
      ).resolves.toBe(4);
      await expect(hostTermsForOffer({ pod_type: 'PAID', no_of_spots: 20 }, priced(), w.venueId, discount)).resolves.toBeNull();
    });

    it('a paid pod with no minimum stores the venue’s own less the host’s seat; one with no spots cannot name one', async () => {
      const w = await seedWorld();
      // The venue is paid for at least 6 people: 5 paid guests and the host — the number the least payout is worked out at.
      await expect(hostTermsForOffer({ pod_type: 'PAID', pod_amount: 1500, no_of_spots: 20, pod_hosts_id: [w.hostId] }, priced(), w.venueId, discount)).resolves.toBe(5);
      // A minimum the host names wins over the venue's own.
      await expect(
        hostTermsForOffer({ pod_type: 'PAID', pod_amount: 1500, no_of_spots: 20, min_paid_guests: 9, pod_hosts_id: [w.hostId] }, priced(), w.venueId, discount)
      ).resolves.toBe(9);
      // A one-spot pod sells no paid seat (the host fills it), so no venue minimum is stored: its payout is
      // held at no paid guests, and with the venue still to pay the host would take home less than nothing.
      await expect(
        hostTermsForOffer({ pod_type: 'PAID', pod_amount: 1500, no_of_spots: 1, pod_hosts_id: [w.hostId] }, priced(), w.venueId, discount)
      ).rejects.toMatchObject({ extensions: { reason: 'HOST_PAYOUT_NOT_POSITIVE' } });
      await expect(hostTermsForOffer({ pod_type: 'PAID', pod_amount: 1500, min_paid_guests: 1 }, priced(), w.venueId, discount)).rejects.toMatchObject({
        extensions: { reason: 'MIN_PAID_GUESTS_RANGE', max: 0 },
      });
    });
  });
});

