import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import * as gateway from '@modules/finance/payment/razorpay.gateway';
import { PartnerIntegrationModel } from '@modules/venues/ecommBrand/partnerIntegration.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueFoodOrderModel } from '../../venueFoodOrder.model';
import { venueFoodOrderService } from '../../venueFoodOrder.service';

/**
 * A venue owner opening their own public menu sees it as guests do, but cannot
 * order from it: paying their own Razorpay account for their own food is not an
 * order. The server refuses it whatever the client shows, so an older app that
 * still offers the cart, or a hand-made call, writes nothing. Razorpay is the
 * only thing replaced.
 */
jest.mock('@modules/finance/payment/razorpay.gateway');
const rzp = jest.mocked(gateway);

async function makeVenue() {
  const owner = new Types.ObjectId();
  const account = await PartnerIntegrationModel.create({
    owner_user_id: owner,
    provider: 'RAZORPAY',
    integrations: { razorpay: { key_id: 'rzp_test_venue', key_secret: 'venue-secret', connected: true } },
  });
  const venue = await VenueModel.create({
    owner_user_id: owner,
    venue_name: 'Cafe Uno',
    status: 'APPROVED',
    is_active: true,
    offers_food: true,
    food_menu: [{ name: 'Paneer Tikka', price: 240, diet: 'VEG' }],
    food_ordering: { enabled: true, razorpay_integration_id: account._id },
  });
  return {
    ownerId: owner.toHexString(),
    venueId: venue._id.toHexString(),
    dishId: venue.food_menu[0]._id.toHexString(),
  };
}

const orderFor = (venue: Awaited<ReturnType<typeof makeVenue>>) => ({
  venue_id: venue.venueId,
  items: [{ item_id: venue.dishId, quantity: 1 }],
  customer_name: 'Asha Rao',
  customer_phone: '9876543210',
  client_key: crypto.randomUUID(),
});

beforeAll(async () => {
  await VenueFoodOrderModel.init();
});

beforeEach(() => {
  rzp.createRazorpayOrder.mockResolvedValue({ id: 'order_rzp_1' } as Awaited<ReturnType<typeof gateway.createRazorpayOrder>>);
});

describe('ordering food from your own venue', () => {
  it('refuses the owner with FOOD_ORDER_OWN_VENUE and writes no order or Razorpay order', async () => {
    const venue = await makeVenue();
    const owner = makeContext({ id: venue.ownerId });

    await expect(venueFoodOrderService.place(owner, orderFor(venue))).rejects.toMatchObject({
      message: 'You cannot order from your own venue',
      extensions: { code: 'FOOD_ORDER_OWN_VENUE' },
    });
    expect(await VenueFoodOrderModel.countDocuments({ venue_id: venue.venueId })).toBe(0);
    expect(rzp.createRazorpayOrder).not.toHaveBeenCalled();
  });

  it('still takes the order from a signed-in member who does not own the venue', async () => {
    const venue = await makeVenue();
    const member = makeContext({ id: new Types.ObjectId().toHexString() });

    const { order } = await venueFoodOrderService.place(member, orderFor(venue));

    expect(order.venue_id).toBe(venue.venueId);
    expect(await VenueFoodOrderModel.countDocuments({ venue_id: venue.venueId })).toBe(1);
  });

  it('still takes the order from a signed-out guest, who has no account to compare', async () => {
    const venue = await makeVenue();
    const guest = makeContext();

    const { order } = await venueFoodOrderService.place(guest, orderFor(venue));

    expect(order.venue_id).toBe(venue.venueId);
  });
});
