/**
 * The venue-offer pricing switches end to end: Create Pod's quote priced with
 * the named host's switches (else the venue's, else Finance's), and a
 * negotiation that keeps the switches its opening offer froze whatever either
 * side — or Finance — changes meanwhile, and how the API reads a quote frozen
 * before the switches. ₹500 a guest for 20 guests at a venue
 * that charges 18% GST, with Duncit's default 10% commission.
 */
import { makeContext } from '@test/harness';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '../../../venue/venue.model';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { venueOfferService } from '../../venueOffer.service';
import { venueOfferResolvers } from '../../venueOffer.resolver';
import { VenueSlotModel } from '../../../venueSlot/venueSlot.model';
import { venuePricingResolvers } from '../../../venuePricing/venuePricing.resolver';
import { announced, loadSlot, placeOffer, request, seedWorld, stubOfferMessages, type OfferMessages, type World } from './offerWorld.fixture';

// A negotiation of several announced moves runs past jest's default 5 s on a busy runner.
jest.setTimeout(30_000);

let messages: OfferMessages;

beforeEach(() => {
  messages = stubOfferMessages();
});

afterEach(() => {
  jest.restoreAllMocks();
});

type Quote = { quoted_price: number; venue_price: number; taxes: number; venue_payout: number; platform_fee: number; total: number };
type QuoteResult = { ok: boolean; quote: Quote & { gst_inclusive: boolean; commission_inclusive: boolean } };

/** Both inclusive: 10,000 quoted → Duncit 1,000; the venue 9,000 of which GST 1,372.88. */
const BOTH_INCLUSIVE = { quoted_price: 10_000, venue_price: 7627.12, taxes: 1372.88, venue_payout: 9000, platform_fee: 1000, total: 10_000 };
/** Both on top (the rule before the switches): 10,000 + 1,800 GST + 1,000 commission. */
const BOTH_ON_TOP = { quoted_price: 10_000, venue_price: 10_000, taxes: 1800, venue_payout: 11_800, platform_fee: 1000, total: 12_800 };

async function seedTaxedWorld(): Promise<World> {
  const w = await seedWorld();
  await VenueModel.updateOne({ _id: w.venueId }, { $set: { 'pricing.gst_enabled': true, gstin: '09ABCDE1234F1Z5' } });
  return w;
}

const setHost = (w: World, finance: Record<string, boolean | null>) =>
  UserModel.updateOne(
    { _id: w.hostId },
    { $set: Object.fromEntries(Object.entries(finance).map(([key, value]) => [`finance.${key}`, value])) }
  );

const DAY_MS = 86_400_000;
/** The fixture's evening, some days later — a window the pod's own hold does not block. */
const later = (days: number) => {
  const r = request();
  const shift = (iso: string) => new Date(Date.parse(iso) + days * DAY_MS).toISOString();
  return { ...r, start_at: shift(r.start_at), end_at: shift(r.end_at) };
};

const quote = (w: World, caller: ReturnType<typeof makeContext>, hostUserId?: string, offer = request()) =>
  venueOfferResolvers.Query.venueOfferQuote(undefined, { venue_id: w.venueId, offer, host_user_id: hostUserId }, caller) as Promise<QuoteResult>;

describe("Create Pod's quote (venueOfferQuote) and the pricing switches", () => {
  it("prices with Finance's default — both inside the offered price — when nobody sets a switch", async () => {
    const w = await seedTaxedWorld();
    const result = await quote(w, makeContext({ id: w.hostId, roles: ['HOST'] }));
    expect(result.ok).toBe(true);
    expect(result.quote).toMatchObject({ ...BOTH_INCLUSIVE, gst_inclusive: true, commission_inclusive: true });
  });

  it("prices with the host's own switches when the host names themself, over the venue's", async () => {
    const w = await seedTaxedWorld();
    await VenueModel.updateOne({ _id: w.venueId }, { $set: { venue_gst_inclusive: true, venue_commission_inclusive: true } });
    await setHost(w, { venue_gst_inclusive: false, venue_commission_inclusive: false });
    const me = makeContext({ id: w.hostId, roles: ['HOST'] });

    expect((await quote(w, me, w.hostId)).quote).toMatchObject({ ...BOTH_ON_TOP, gst_inclusive: false, commission_inclusive: false });
    // An older app build names no host: the venue's own switches price it.
    expect((await quote(w, me)).quote).toMatchObject(BOTH_INCLUSIVE);
  });

  it("follows the venue's switch where the host has none: GST on top, commission inside → 11,620", async () => {
    const w = await seedTaxedWorld();
    await VenueModel.updateOne({ _id: w.venueId }, { $set: { venue_gst_inclusive: false } });
    const result = await quote(w, makeContext({ id: w.hostId, roles: ['HOST'] }), w.hostId);
    expect(result.quote).toMatchObject({
      gst_inclusive: false,
      commission_inclusive: true,
      venue_price: 9000,
      taxes: 1620,
      venue_payout: 10_620,
      platform_fee: 1000,
      total: 11_620,
    });
  });

  it.each([['ALL_PODS_ACCESS'], ['CLUB_ADMIN']])(
    "lets %s (pod staff, or a club admin) creating a pod for a host price it with that host's switches",
    async (role) => {
      const w = await seedTaxedWorld();
      await setHost(w, { venue_gst_inclusive: true, venue_commission_inclusive: false });
      // GST inside, commission on top: the venue is paid the whole 10,000, Duncit's 1,000 on top.
      expect((await quote(w, makeContext({ roles: [role] }), w.hostId)).quote).toMatchObject({
        gst_inclusive: true,
        commission_inclusive: false,
        venue_price: 8474.58,
        taxes: 1525.42,
        venue_payout: 10_000,
        platform_fee: 1000,
        total: 11_000,
      });
    }
  );

  it("refuses another host's switches to a plain host who is neither pod staff nor a club admin", async () => {
    const w = await seedTaxedWorld();
    expect(() => quote(w, makeContext({ roles: ['HOST'] }), w.hostId)).toThrow(
      expect.objectContaining({ extensions: expect.objectContaining({ code: 'FORBIDDEN' }) })
    );
  });
});

describe('a negotiation keeps the switches its opening offer froze', () => {
  /** Every level now says "on top": the host, the venue and Finance's default. */
  async function everyoneSwitchesToOnTop(w: World) {
    await setHost(w, { venue_gst_inclusive: false, venue_commission_inclusive: false });
    await VenueModel.updateOne({ _id: w.venueId }, { $set: { venue_gst_inclusive: false, venue_commission_inclusive: false } });
    await FinanceSettingsModel.updateOne(
      { singleton_key: 'finance' },
      { $set: { venue_gst_inclusive: false, venue_commission_inclusive: false } },
      { upsert: true }
    );
  }

  it("prices the venue's counter and the host's counter-back inside the price, as the offer was opened", async () => {
    const w = await seedTaxedWorld();
    const slotId = await placeOffer(messages, w);
    expect((await loadSlot(slotId))?.offer?.quote).toMatchObject({ ...BOTH_INCLUSIVE, gst_inclusive: true, commission_inclusive: true });

    await everyoneSwitchesToOnTop(w);

    // The venue counters at ₹600 a guest: 12,000 with both still inside.
    await venueOfferService.counter(w.ownerId, slotId, { model: 'PER_GUEST', rate: 600 }, '', 1);
    await announced(messages, w, slotId, { event: 'COUNTER', round: 2, notified: 'HOST_VENUE_COUNTER_OFFER' });
    expect((await loadSlot(slotId))?.offer?.counter?.quote).toMatchObject({
      gst_inclusive: true,
      commission_inclusive: true,
      quoted_price: 12_000,
      venue_payout: 10_800,
      platform_fee: 1200,
      total: 12_000,
    });

    // The host answers at ₹550: still the opening offer's switches, not their new ones.
    await venueOfferService.hostCounter(w.hostId, w.podId, { model: 'PER_GUEST', rate: 550 }, '', 2);
    await announced(messages, w, slotId, { event: 'COUNTER', round: 3, notified: 'VENUE_OFFER_RECEIVED' });
    expect((await loadSlot(slotId))?.offer?.quote).toMatchObject({
      gst_inclusive: true,
      commission_inclusive: true,
      quoted_price: 11_000,
      venue_payout: 9900,
      platform_fee: 1100,
      total: 11_000,
    });

    // A new offer from the same host (another evening) is priced by the switches as they are now.
    const fresh = await quote(w, makeContext({ id: w.hostId, roles: ['HOST'] }), w.hostId, later(1));
    expect(fresh.ok).toBe(true);
    expect(fresh.quote).toMatchObject(BOTH_ON_TOP);
  });

  it('counters an offer opened before the switches (its quote carries none) on top, as it was opened', async () => {
    const w = await seedTaxedWorld();
    const slotId = await placeOffer(messages, w);
    // A quote frozen before the switches: no quoted price, no flags, priced both on top.
    await VenueSlotModel.collection.updateOne(
      { _id: (await loadSlot(slotId))?._id },
      {
        $unset: { 'offer.quote.quoted_price': '', 'offer.quote.gst_inclusive': '', 'offer.quote.commission_inclusive': '' },
        $set: { 'offer.quote.venue_price': 10_000, 'offer.quote.taxes': 1800, 'offer.quote.venue_payout': 11_800, 'offer.quote.total': 12_800 },
      }
    );

    await venueOfferService.counter(w.ownerId, slotId, { model: 'PER_GUEST', rate: 600 }, '', 1);
    await announced(messages, w, slotId, { event: 'COUNTER', round: 2, notified: 'HOST_VENUE_COUNTER_OFFER' });
    expect((await loadSlot(slotId))?.offer?.counter?.quote).toMatchObject({
      gst_inclusive: false,
      commission_inclusive: false,
      venue_price: 12_000,
      taxes: 2160,
      venue_payout: 14_160,
      platform_fee: 1200,
      total: 15_360,
    });
  });
});

describe('VenuePriceBreakdown — the new fields on every quote the API shows', () => {
  const fields = venuePricingResolvers.VenuePriceBreakdown;

  it('reads a quote frozen before the switches as priced both on top: its quoted price is its venue price', () => {
    const legacy = { venue_price: 10_000, venue_payout: 11_800, total: 12_800 };
    expect(fields.quoted_price(legacy)).toBe(10_000);
    expect(fields.gst_inclusive(legacy)).toBe(false);
    expect(fields.commission_inclusive(legacy)).toBe(false);
  });

  it('answers what a quote priced with the switches froze', () => {
    const priced = { ...BOTH_INCLUSIVE, gst_inclusive: true, commission_inclusive: true };
    expect(fields.quoted_price(priced)).toBe(10_000);
    expect(fields.gst_inclusive(priced)).toBe(true);
    expect(fields.commission_inclusive(priced)).toBe(true);
  });
});
