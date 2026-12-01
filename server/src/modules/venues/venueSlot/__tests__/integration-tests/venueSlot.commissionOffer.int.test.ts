/**
 * The booking request a venue owner reads, on a pod that carries the venue's
 * commission offer: what Duncit takes and what the venue receives are the
 * figures the pod will settle at, on a host's offer and on an ordinary slot.
 */
import { Types } from 'mongoose';
import { venueOfferService } from '../../../venueOffer/venueOffer.service';
import { request, seedWorld, stubOfferMessages } from '../../../venueOffer/__tests__/integration-tests/offerWorld.fixture';
import { VenueModel } from '../../../venue/venue.model';
import { VenueSlotModel } from '../../venueSlot.model';
import { venueSlotService } from '../../venueSlot.service';
import { PodModel } from '@modules/pods/pod/pod.model';

const commissionOffer = (venueId: string) => ({
  offer_id: new Types.ObjectId(),
  member_id: new Types.ObjectId(),
  kind: 'VENUE',
  user_id: new Types.ObjectId(),
  venue_id: new Types.ObjectId(venueId),
  name: 'Diwali',
  discount_pct: 100,
  components: ['VENUE_COMMISSION'],
});

beforeEach(() => {
  stubOfferMessages();
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('shows a host’s offer with Duncit’s commission taken off', async () => {
  const world = await seedWorld();
  await VenueModel.updateOne({ _id: world.venueId }, { $set: { venue_commission_pct: 20 } });
  const slot = await venueOfferService.place(world.podId, world.venueId, request(), false, { hostUserId: world.hostId });
  const standard = await venueSlotService.decisionDetail(world.ownerId, String(slot._id));
  expect(standard.venue_commission_pct).toBe(20);
  expect(standard.venue_commission_amount).toBeGreaterThan(0);

  await PodModel.updateOne({ _id: world.podId }, { $set: { commission_offers: [commissionOffer(world.venueId)] } });
  const offered = await venueSlotService.decisionDetail(world.ownerId, String(slot._id));
  expect(offered).toMatchObject({ venue_commission_pct: 0, venue_commission_amount: 0 });
  // The price the host offered is unchanged: the venue keeps what Duncit gave up.
  expect(offered.venue_receives).toBe(Math.round((standard.venue_receives + standard.venue_commission_amount) * 100) / 100);
});

it('shows an ordinary slot the same way, on a pod with no spots recorded', async () => {
  const world = await seedWorld();
  await VenueModel.updateOne({ _id: world.venueId }, { $set: { venue_commission_pct: 20 } });
  await PodModel.collection.updateOne({ _id: new Types.ObjectId(world.podId) }, { $set: { no_of_spots: null } });
  const start = new Date(Date.now() + 3 * 86_400_000);
  const slot = await VenueSlotModel.create({
    venue_id: world.venueId,
    owner_user_id: world.ownerId,
    start_at: start,
    end_at: new Date(start.getTime() + 3_600_000),
    price: 1000,
    status: 'PENDING',
    booked_by_pod_id: world.podId,
  });
  expect(await venueSlotService.decisionDetail(world.ownerId, String(slot._id))).toMatchObject({
    venue_commission_pct: 20,
    venue_commission_amount: 200,
    venue_receives: 800,
  });
  await PodModel.updateOne({ _id: world.podId }, { $set: { commission_offers: [commissionOffer(world.venueId)] } });
  expect(await venueSlotService.decisionDetail(world.ownerId, String(slot._id))).toMatchObject({
    venue_commission_pct: 0,
    venue_commission_amount: 0,
    venue_receives: 1000,
  });
});
