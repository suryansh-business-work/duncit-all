/**
 * A venue's own published slot, booked by a pod, freezes its price with
 * Duncit's venue commission inside that price or on top of it — the commission
 * switch resolved host → venue → Finance's default — so the booking settles on
 * exactly what was frozen. A slot carries no GST line of its own.
 */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { moneyRates, venuePricingService } from '../../venuePricing.service';

// The first write in a fresh database creates every collection and index.
jest.setTimeout(30_000);

const HOUR = 3_600_000;
let seq = 0;

async function seedVenue(own: Record<string, unknown> = {}) {
  const venue = await VenueModel.create({ owner_user_id: new Types.ObjectId(), venue_name: `Slot Cafe ${++seq}`, ...own });
  return venue;
}

async function seedSlot(venueId: Types.ObjectId, price: number, over: Record<string, unknown> = {}) {
  const start = new Date(Date.now() + 24 * HOUR);
  const slot = await VenueSlotModel.create({
    venue_id: venueId,
    owner_user_id: new Types.ObjectId(),
    start_at: start,
    end_at: new Date(start.getTime() + 2 * HOUR),
    price,
    status: 'BOOKED',
    ...over,
  });
  return String(slot._id);
}

async function seedHost(finance: Record<string, boolean | null>) {
  const host = await UserModel.create({ auth: { email: `slot-host-${++seq}@x.com` }, profile: { first_name: 'Asha' }, finance });
  return String(host._id);
}

const snapshotOf = async (slotId: string) => (await VenueSlotModel.findById(slotId).lean())?.price_snapshot;

describe('moneyRates', () => {
  it("prices in the venue's GST only while the venue holds a valid GSTIN", async () => {
    await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { gst_pct: 18 } }, { upsert: true });
    const registered = await seedVenue({ gstin: '09ABCDE1234F1Z5' });
    const unregistered = await seedVenue();
    expect((await moneyRates(String(registered._id))).gstPct).toBe(18);
    expect((await moneyRates(String(unregistered._id))).gstPct).toBe(0);
  });
});

describe('venuePricingService.freezeSlotPrice', () => {
  it("freezes Finance's default: the commission inside the slot's price, the venue paid the rest", async () => {
    const venue = await seedVenue();
    const slotId = await seedSlot(venue._id, 1000);

    const booked = await venuePricingService.freezeSlotPrice(slotId, 0, null);

    expect(booked).not.toBeNull();
    expect(await snapshotOf(slotId)).toMatchObject({
      model: 'PER_SLOT',
      base: 1000,
      quoted_price: 1000,
      gst_inclusive: true,
      commission_inclusive: true,
      venue_price: 900,
      gst_pct: 0,
      taxes: 0,
      venue_payout: 900,
      platform_fee_pct: 10,
      platform_fee: 100,
      total: 1000,
    });
  });

  it("adds the commission on top when the booking host's switch says so, whatever the venue's says", async () => {
    const venue = await seedVenue({ venue_commission_inclusive: true });
    const slotId = await seedSlot(venue._id, 1000);
    const hostId = await seedHost({ venue_commission_inclusive: false });

    await venuePricingService.freezeSlotPrice(slotId, 0, hostId);

    expect(await snapshotOf(slotId)).toMatchObject({
      quoted_price: 1000,
      commission_inclusive: false,
      venue_price: 1000,
      venue_payout: 1000,
      platform_fee: 100,
      total: 1100,
    });
  });

  it("follows the venue's switch for a host who has none, and Finance's when the venue has none either", async () => {
    const onTopVenue = await seedVenue({ venue_commission_inclusive: false, venue_commission_pct: 15 });
    const follower = await seedHost({});
    const first = await seedSlot(onTopVenue._id, 400);
    await venuePricingService.freezeSlotPrice(first, 0, follower);
    expect(await snapshotOf(first)).toMatchObject({ platform_fee_pct: 15, venue_payout: 400, platform_fee: 60, total: 460 });

    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { venue_commission_inclusive: false } },
      { upsert: true }
    );
    const plain = await seedVenue();
    const second = await seedSlot(plain._id, 400);
    await venuePricingService.freezeSlotPrice(second, 0, follower);
    expect(await snapshotOf(second)).toMatchObject({ commission_inclusive: false, venue_payout: 400, platform_fee: 40, total: 440 });
  });

  it("prices a per-person slot for the pod's people, the commission rounded to the paisa", async () => {
    const venue = await seedVenue({ venue_commission_pct: 7.5 });
    const slotId = await seedSlot(venue._id, 33.33, { pricing_mode: 'PER_PAX' });

    await venuePricingService.freezeSlotPrice(slotId, 3, null);

    // 3 × 33.33 = 99.99; 7.5% of it is 7.49925 → 7.50, inside: the venue is paid 92.49.
    expect(await snapshotOf(slotId)).toMatchObject({
      model: 'PER_PAX',
      pax: 3,
      quoted_price: 99.99,
      venue_payout: 92.49,
      platform_fee: 7.5,
      total: 99.99,
    });
  });

  it('leaves a slot that already carries a frozen price alone, and answers nothing for a missing one', async () => {
    const venue = await seedVenue();
    const slotId = await seedSlot(venue._id, 1000);
    await venuePricingService.freezeSlotPrice(slotId, 0, null);
    const frozen = await snapshotOf(slotId);
    // A host whose switch would price it differently changes nothing once it is frozen.
    const hostId = await seedHost({ venue_commission_inclusive: false });
    expect(await venuePricingService.freezeSlotPrice(slotId, 0, hostId)).toBeNull();
    expect(await snapshotOf(slotId)).toEqual(frozen);
    expect(await venuePricingService.freezeSlotPrice(new Types.ObjectId().toHexString(), 0, null)).toBeNull();
  });

  it('never fails the booking: an unreadable slot id is logged and answers nothing', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    try {
      await expect(venuePricingService.freezeSlotPrice('not-an-id', 0, null)).resolves.toBeNull();
      expect(error).toHaveBeenCalledWith('venuePricing', 'freezeSlotPrice', expect.objectContaining({ slot_id: 'not-an-id' }));
    } finally {
      error.mockRestore();
    }
  });
});
