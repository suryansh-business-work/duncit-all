/**
 * The countdown notification follows the bargaining: it is on the venue's phone
 * exactly while the next answer is the venue's.
 */
import { Types } from 'mongoose';
import { venueOfferService } from '../../venueOffer.service';
import { venueOfferReviseService as revise } from '../../venueOffer.revise';
import { VenueRequestPushModel } from '../../venueRequestPush.model';
import { venueSlotService } from '../../../venueSlot/venueSlot.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import * as pushGateway from '@modules/engagement/notification/notification.push';
import {
  announced,
  eventually,
  placeOffer,
  seedWorld,
  stubOfferMessages,
  type OfferMessages,
  type World,
} from './offerWorld.fixture';

jest.setTimeout(30_000);

let messages: OfferMessages;
let phones: jest.SpyInstance;

beforeEach(() => {
  messages = stubOfferMessages();
  jest.spyOn(pushGateway, 'ensureVapid').mockResolvedValue(undefined);
  phones = jest.spyOn(pushGateway, 'pushToPhones').mockResolvedValue([]);
  jest.spyOn(pushGateway, 'pushToBrowsers').mockResolvedValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const round = async (slotId: string) => (await VenueRequestPushModel.findOne({ slot_id: slotId }).lean())?.round ?? null;
const pushed = () => phones.mock.calls.map(([message]) => message.title);
const TERMS = { model: 'PER_GUEST' as const, rate: 600, min_guests: 8, offerings: ['Projector'] };

async function venueCounters(w: World, slotId: string) {
  await venueOfferService.counter(w.ownerId, slotId, TERMS, 'Snacks are extra', 1);
  await announced(messages, w, slotId, { event: 'COUNTER', round: 2, notified: 'HOST_VENUE_COUNTER_OFFER' });
}

describe('the countdown notification through a negotiation', () => {
  it("still reaches the venue for the host's changed counter on a pod with no stored title", async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await venueCounters(w, slotId);
    await venueOfferService.hostCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 550, min_guests: 7 }, 'Halfway?', 2);
    await announced(messages, w, slotId, { event: 'COUNTER', round: 3, notified: 'VENUE_OFFER_RECEIVED' });
    await PodModel.collection.updateOne({ _id: new Types.ObjectId(w.podId) }, { $unset: { pod_title: '' } });

    await revise.editCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 560, min_guests: 7 }, 'A little more', 3);

    expect(pushed().at(-1)).toBe('Host countered: ');
    expect(await VenueRequestPushModel.findOne({ slot_id: slotId }).lean()).toMatchObject({ round: 4, pod_title: '' });
  });

  it("is sent for the offer with a silent inbox note, taken down for the venue's counter, and sent again for the host's", async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);

    expect(pushed()).toEqual(['New booking request: Rooftop Jam']);
    expect(await round(slotId)).toBe(1);
    expect(messages.inApp).toHaveBeenCalledWith(expect.objectContaining({ title: 'New booking offer', silent: true }));

    await venueCounters(w, slotId);
    expect(await round(slotId)).toBeNull();

    await venueOfferService.hostCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 550, min_guests: 7 }, 'Halfway?', 2);
    await announced(messages, w, slotId, { event: 'COUNTER', round: 3, notified: 'VENUE_OFFER_RECEIVED' });
    expect(pushed()).toEqual(['New booking request: Rooftop Jam', 'Host countered: Rooftop Jam']);
    expect(await round(slotId)).toBe(3);

    // The host changes that counter before the venue saw it: a new round, pushed again.
    await revise.editCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 560, min_guests: 7 }, 'A little more', 3);
    expect(pushed()).toHaveLength(3);
    expect(await round(slotId)).toBe(4);

    // Taken back: the venue's own counter stands again, so the answer is the host's.
    await revise.withdrawCounter(w.hostId, w.podId, 4);
    expect(await round(slotId)).toBeNull();
  });

  it('starts the reminders again, without a push, when the venue takes its counter back', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await venueCounters(w, slotId);

    await revise.withdrawCounter(w.ownerId, w.podId, 2);

    expect(await round(slotId)).toBe(3);
    expect(pushed()).toHaveLength(1);
  });

  it.each([
    ['accepts', (w: World, slotId: string) => venueSlotService.approveRequest(w.ownerId, slotId, 1)],
    ['declines', (w: World, slotId: string) => venueSlotService.declineRequest(w.ownerId, slotId, 'Booked', 1)],
  ])('is taken down as soon as the venue %s', async (_what, answer) => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);

    await answer(w, slotId);

    await eventually(async () => expect(await round(slotId)).toBeNull());
  });
});
