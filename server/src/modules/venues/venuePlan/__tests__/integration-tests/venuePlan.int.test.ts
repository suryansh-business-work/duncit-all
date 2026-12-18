/**
 * Venue plans against the in-memory database: the price list, buying online,
 * money an admin records, who may do what, the lock on features, the sweep,
 * and what the Venues console reads about a venue's use. Only Razorpay's
 * network calls are replaced.
 */
import { Types } from 'mongoose';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import * as gateway from '@modules/finance/payment/razorpay.gateway';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueFootfallHourModel } from '@modules/venues/venueCamera/venueFootfall.model';
import { guest, makeVenue, refusal, seedFoodOrder, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { makeContext } from '@test/harness';
import { applyPurchase, markPurchasePaid } from '../../venuePlan.apply';
import { assertVenuePlan, venuePlanIncludes } from '../../venuePlan.gate';
import { VenuePlanHoldingModel, VenuePlanPriceModel, VenuePlanPurchaseModel } from '../../venuePlan.model';
import { startVenuePlanSweep, sweepVenuePlans } from '../../venuePlan.payment';
import { venuePlanResolvers } from '../../venuePlan.resolver';
import { venuePlanService } from '../../venuePlan.service';

jest.mock('@modules/finance/payment/razorpay.gateway', () => ({
  ...jest.requireActual('@modules/finance/payment/razorpay.gateway'),
  createRazorpayOrder: jest.fn(),
  getRazorpayKeys: jest.fn(),
  findCapturedPaymentForOrder: jest.fn(),
  verifyRazorpaySignature: jest.fn(),
}));

const razorpay = jest.mocked(gateway);
const { Query, Mutation } = venuePlanResolvers;

const DAY_MS = 24 * 60 * 60 * 1000;
const staff = (role: string) => makeContext({ id: new Types.ObjectId().toHexString(), roles: [role] });
const superAdmin = staff('SUPER_ADMIN');

type Plan = 'FREE' | 'BASIC' | 'SMART' | 'AI_SMART_PLUS';
const status = (venue: SmartVenue, ctx = venue.owner) => Query.venuePlanStatus({}, { venue_id: venue.venueId }, ctx);
const start = (venue: SmartVenue, plan: Plan, ctx = venue.owner) => Mutation.startVenuePlanPurchase({}, { input: { venue_id: venue.venueId, plan } }, ctx);
const confirm = (venue: SmartVenue, purchase_id: string, ctx = venue.owner) =>
  Mutation.confirmVenuePlanPurchase(
    {},
    { input: { purchase_id, razorpay_payment_id: 'pay_1', razorpay_signature: 'signed' } as { purchase_id: string } },
    ctx
  );

let slip = 0;
const record = (venue: SmartVenue, plan: Plan, amount_paise: number, extra: Record<string, unknown> = {}, ctx = superAdmin) => {
  slip += 1;
  return Mutation.recordVenuePlanPayment(
    {},
    { input: { venue_id: venue.venueId, plan, method: 'BANK_TRANSFER', amount_paise, reference: `NEFT-${slip}`, ...extra } },
    ctx
  );
};

/** Move a venue's running plan so it ends `days` from now. */
const endsIn = async (venue: SmartVenue, days: number) => {
  const ends = new Date(Date.now() + days * DAY_MS);
  await VenuePlanHoldingModel.updateOne(
    { venue_id: venue.venueId },
    { $set: { ends_at: ends, starts_at: new Date(ends.getTime() - 365 * DAY_MS) } }
  );
};

beforeAll(async () => {
  await VenuePlanPurchaseModel.init();
  await VenuePlanHoldingModel.init();
});

let orders = 0;
beforeEach(async () => {
  await setVenueSmartFlags(true);
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { gst_registered: false } }, { upsert: true });
  razorpay.getRazorpayKeys.mockResolvedValue({ keyId: 'rzp_test', keySecret: 'secret' });
  razorpay.createRazorpayOrder.mockImplementation(async () => {
    orders += 1;
    return { id: `order_${orders}` };
  });
  razorpay.verifyRazorpaySignature.mockResolvedValue(true);
  razorpay.findCapturedPaymentForOrder.mockResolvedValue(null);
});

describe('the price list', () => {
  it('is public, starts at Free and carries the launch prices', async () => {
    const plans = await Query.venuePlans();
    expect(plans.map((row) => [row.plan, row.annual_price_paise, row.gst_pct])).toEqual([
      ['FREE', 0, 0],
      ['BASIC', 499_900, 0],
      ['SMART', 999_900, 0],
      ['AI_SMART_PLUS', 1_999_900, 0],
    ]);
  });

  it('sells a plan only once something it adds works, and names what is still to come', async () => {
    await setVenueSmartFlags(false);
    await setVenueSmartFlags(true, [VENUE_SMART_FLAG.TABLES]);
    const plans = await Query.venuePlans();
    expect(plans.map((row) => [row.plan, row.on_sale, row.live_features])).toEqual([
      ['FREE', true, []],
      ['BASIC', true, [VENUE_SMART_FLAG.TABLES]],
      ['SMART', false, [VENUE_SMART_FLAG.TABLES]],
      ['AI_SMART_PLUS', false, [VENUE_SMART_FLAG.TABLES]],
    ]);
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await refusal(() => start(venue, 'SMART'))).toMatchObject({ code: 'VENUE_PLAN_NOT_AVAILABLE', message: 'This plan is coming soon' });
    expect(razorpay.createRazorpayOrder).not.toHaveBeenCalled();
    expect(await start(venue, 'BASIC')).toMatchObject({ amount_paise: 499_900 });
  });

  it('takes a new price from a Super Admin only, and bills the next buyer with it', async () => {
    const input = { plan: 'SMART', annual_price_paise: 1_200_000 };
    expect(await refusal(() => Mutation.updateVenuePlanPrice({}, { input }, staff('ONBOARDING_MANAGER')))).toMatchObject({ code: 'FORBIDDEN' });
    const plans = await Mutation.updateVenuePlanPrice({}, { input }, superAdmin);
    expect(plans.find((row) => row.plan === 'SMART')?.annual_price_paise).toBe(1_200_000);
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await Query.venuePlanQuote({}, { input: { venue_id: venue.venueId, plan: 'SMART' } }, venue.owner)).toMatchObject({ move: 'BUY', total_paise: 1_200_000 });
    await VenuePlanPriceModel.deleteMany({});
  });

  it('adds GST once Duncit is registered', async () => {
    await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { gst_registered: true, gst_pct: 18 } });
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await Query.venuePlanQuote({}, { input: { venue_id: venue.venueId, plan: 'BASIC' } }, venue.owner)).toMatchObject({
      gst_pct: 18,
      gst_paise: 89_982,
      total_paise: 589_882,
    });
  });
});

describe('choosing a plan', () => {
  it('notes the choice and shows the payment as pending, but switches nothing on', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await status(venue)).toMatchObject({ plan: 'FREE', status: 'FREE', features: [], payment_pending: false, ends_at: null });
    const chosen = await Mutation.chooseVenuePlan({}, { input: { venue_id: venue.venueId, plan: 'SMART' } }, staff('ONBOARDING_MANAGER'));
    expect(chosen).toMatchObject({ plan: 'FREE', status: 'FREE', features: [], requested_plan: 'SMART', payment_pending: true });
    expect(await venuePlanIncludes(venue.venueId, VENUE_SMART_FLAG.POS)).toBe(false);
  });
});

describe('paying online', () => {
  it('starts the plan only when Razorpay holds the money', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const checkout = await start(venue, 'BASIC');
    expect(checkout).toMatchObject({ razorpay_key_id: 'rzp_test', amount_paise: 499_900, currency: 'INR', purchase: { status: 'PENDING' } });

    expect(await confirm(venue, checkout.purchase.id)).toMatchObject({ status: 'PENDING', ends_at: null });
    expect(await status(venue)).toMatchObject({ plan: 'FREE' });

    razorpay.findCapturedPaymentForOrder.mockResolvedValue({ id: 'pay_1', amount: 499_900 });
    expect(await confirm(venue, checkout.purchase.id)).toMatchObject({ status: 'PAID', reference: 'pay_1', recorded_by_id: null });
    expect(await status(venue)).toMatchObject({ plan: 'BASIC', status: 'ACTIVE', last_plan: 'BASIC', payment_pending: false });
  });

  it('gives one year however many times the same payment is confirmed', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const { purchase } = await start(venue, 'BASIC');
    razorpay.findCapturedPaymentForOrder.mockResolvedValue({ id: 'pay_1', amount: 499_900 });
    const row = await venuePlanService.purchase(purchase.id);
    await Promise.all([markPurchasePaid(row, 'pay_1'), markPurchasePaid(row, 'pay_1'), confirm(venue, purchase.id)]);
    await applyPurchase(await venuePlanService.purchase(purchase.id));
    const now = await status(venue);
    expect(now.days_left).toBeGreaterThanOrEqual(365);
    expect(now.days_left).toBeLessThanOrEqual(366);
  });

  it('leaves the plan off when the captured amount is not the bill', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const { purchase } = await start(venue, 'BASIC');
    razorpay.findCapturedPaymentForOrder.mockResolvedValue({ id: 'pay_1', amount: 100 });
    expect(await confirm(venue, purchase.id)).toMatchObject({ status: 'PENDING' });
    expect(await status(venue)).toMatchObject({ plan: 'FREE' });
  });

  it('refuses a forged signature before asking Razorpay anything', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const { purchase } = await start(venue, 'BASIC');
    razorpay.verifyRazorpaySignature.mockResolvedValue(false);
    expect(await refusal(() => confirm(venue, purchase.id))).toEqual(expect.objectContaining({ code: 'BAD_USER_INPUT', message: 'This payment could not be verified' }));
    expect(razorpay.findCapturedPaymentForOrder).not.toHaveBeenCalled();
  });

  it('reopens the same checkout on a second tap', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const [first, second] = [await start(venue, 'SMART'), await start(venue, 'SMART')];
    expect(second.razorpay_order_id).toBe(first.razorpay_order_id);
    expect(razorpay.createRazorpayOrder).toHaveBeenCalledTimes(1);
  });

  it('is for the owner alone: staff, strangers and signed-out callers are refused', async () => {
    const [venue, other] = [await makeVenue('Brew Lab', 'FREE'), await makeVenue('Other', 'FREE')];
    expect(await refusal(() => start(venue, 'BASIC', superAdmin))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => start(venue, 'BASIC', other.owner))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => start(venue, 'BASIC', guest()))).toMatchObject({ code: 'UNAUTHENTICATED' });
    const { purchase } = await start(venue, 'BASIC');
    expect(await refusal(() => confirm(venue, purchase.id, other.owner))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => confirm(venue, 'not-an-id'))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(() => confirm(venue, new Types.ObjectId().toHexString()))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses Free, and a change whose bill is too small for Razorpay', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await refusal(() => start(venue, 'FREE'))).toMatchObject({ code: 'BAD_USER_INPUT' });
    await record(venue, 'BASIC', 499_900);
    await VenuePlanHoldingModel.updateOne({ venue_id: venue.venueId }, { $set: { value_paise: 90_000_000 } });
    expect(await refusal(() => start(venue, 'SMART'))).toMatchObject({ code: 'VENUE_PLAN_NOT_AVAILABLE', message: 'Contact Duncit to make this change' });
  });
});

describe('money an admin records', () => {
  it('starts the plan at once and keeps who recorded it and against which slip', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const paid = await record(venue, 'SMART', 999_900, { reference: ' neft-abc1 ', note: 'Paid at the meeting' });
    expect(paid).toMatchObject({ status: 'PAID', method: 'BANK_TRANSFER', reference: 'NEFT-ABC1', note: 'Paid at the meeting', recorded_by_id: superAdmin.user?.id });
    expect(await status(venue)).toMatchObject({ plan: 'SMART', status: 'ACTIVE' });
    expect(await Query.venuePlanPurchases({}, { venue_id: venue.venueId }, venue.owner)).toEqual([paid]);
  });

  it('refuses a part payment, a slip used before and a missing reference, and starts nothing', async () => {
    const [venue, other] = [await makeVenue('Brew Lab', 'FREE'), await makeVenue('Other', 'FREE')];
    expect(await refusal(() => record(venue, 'BASIC', 499_800))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'The amount received must be ₹4999.00' });
    await record(other, 'BASIC', 499_900, { reference: 'SAME-SLIP' });
    expect(await refusal(() => record(venue, 'BASIC', 499_900, { reference: 'same-slip' }))).toMatchObject({ code: 'CONFLICT' });
    expect(await refusal(() => record(venue, 'BASIC', 499_900, { reference: ' ' }))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => record(venue, 'BASIC', 499_900, { method: 'RAZORPAY' }))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await status(venue)).toMatchObject({ plan: 'FREE' });
  });

  it('is refused to the owner and to somebody who only has the Venues console role', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await refusal(() => record(venue, 'BASIC', 499_900, {}, venue.owner))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => record(venue, 'BASIC', 499_900, {}, staff('ALL_VENUES_ACCESS')))).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('passes on a database failure that is not a repeated slip', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    jest.spyOn(VenuePlanPurchaseModel, 'create').mockRejectedValueOnce(new Error('disk full') as never);
    await expect(record(venue, 'BASIC', 499_900)).rejects.toThrow('disk full');
  });
});

describe('changing plans', () => {
  it('credits the unused days on an upgrade and refuses going down', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    await record(venue, 'BASIC', 499_900);
    await endsIn(venue, 182.5);
    const quote = await Query.venuePlanQuote({}, { input: { venue_id: venue.venueId, plan: 'SMART' } }, venue.owner);
    expect(quote.move).toBe('UPGRADE');
    expect(Math.abs(quote.credit_paise - 249_950)).toBeLessThanOrEqual(1);
    await VenuePlanHoldingModel.updateOne({ venue_id: venue.venueId }, { $set: { plan: 'SMART' } });
    expect(await refusal(() => start(venue, 'BASIC'))).toMatchObject({ code: 'VENUE_PLAN_NOT_AVAILABLE', message: 'This venue already has a higher plan' });
  });

  it('renews in the last 60 days only', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    await record(venue, 'BASIC', 499_900);
    expect(await refusal(() => start(venue, 'BASIC'))).toMatchObject({ message: 'This plan can be renewed in its last 60 days' });
    await endsIn(venue, 30);
    await record(venue, 'BASIC', 499_900);
    expect((await status(venue)).days_left).toBeGreaterThan(390);
  });

  it('keeps the higher plan and flags the money when a lower one is paid for afterwards', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const { purchase } = await start(venue, 'BASIC');
    await record(venue, 'SMART', 999_900);
    razorpay.findCapturedPaymentForOrder.mockResolvedValue({ id: 'pay_late', amount: 499_900 });
    expect(await confirm(venue, purchase.id)).toMatchObject({ status: 'REVIEW' });
    expect(await status(venue)).toMatchObject({ plan: 'SMART' });
  });
});

describe('the lock on features', () => {
  it('opens what the plan covers, closes the rest, and closes all of it when the year ends', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    await record(venue, 'BASIC', 499_900);
    await expect(assertVenuePlan(venue.venueId, VENUE_SMART_FLAG.TABLE_QR)).resolves.toBeUndefined();
    await expect(assertVenuePlan(venue.venueId, VENUE_SMART_FLAG.POS)).rejects.toMatchObject({
      extensions: { code: 'VENUE_PLAN_REQUIRED', flag: VENUE_SMART_FLAG.POS, plan: 'SMART' },
    });
    await endsIn(venue, -1);
    expect(await venuePlanIncludes(venue.venueId, VENUE_SMART_FLAG.TABLE_QR)).toBe(false);
    expect(await status(venue)).toMatchObject({ plan: 'FREE', status: 'EXPIRED', last_plan: 'BASIC', days_left: null });
  });

  it('never locks a feature no plan sells', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await venuePlanIncludes(venue.venueId, 'studio_venue_pods')).toBe(true);
  });
});

describe('the sweep', () => {
  const later = () => Date.now() + 10 * 60_000;

  it('starts the plan of an owner who closed the page after paying', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    await start(venue, 'BASIC');
    razorpay.findCapturedPaymentForOrder.mockResolvedValue({ id: 'pay_swept', amount: 499_900 });
    await sweepVenuePlans();
    expect(await status(venue)).toMatchObject({ plan: 'FREE' });
    await sweepVenuePlans(later());
    expect(await status(venue)).toMatchObject({ plan: 'BASIC' });
  });

  it('finishes a payment whose plan never started, and one failure does not stop the rest', async () => {
    const [broken, venue] = [await makeVenue('Broken', 'FREE'), await makeVenue('Brew Lab', 'FREE')];
    await start(broken, 'BASIC');
    razorpay.findCapturedPaymentForOrder.mockRejectedValue(new Error('Razorpay is down'));
    const busy = jest.spyOn(VenuePlanHoldingModel, 'updateOne').mockResolvedValue({ modifiedCount: 0 } as never);
    expect(await record(venue, 'SMART', 999_900)).toMatchObject({ status: 'PAID', starts_at: null });
    expect(busy).toHaveBeenCalledTimes(5);
    busy.mockRestore();
    expect(await status(venue)).toMatchObject({ plan: 'FREE' });
    await sweepVenuePlans(later());
    expect(await status(venue)).toMatchObject({ plan: 'SMART' });
    expect(await status(broken)).toMatchObject({ plan: 'FREE' });
  });

  it('does not run on its own under test', () => {
    expect(() => startVenuePlanSweep()).not.toThrow();
  });
});

describe('usage for the Venues console', () => {
  const usage = (venue: SmartVenue, from: string, to: string, ctx = staff('ALL_VENUES_ACCESS')) =>
    Query.venuePlanUsage({}, { venue_id: venue.venueId, from, to }, ctx);
  const around = () => [new Date(Date.now() - DAY_MS).toISOString(), new Date(Date.now() + DAY_MS).toISOString()] as const;

  it('counts only this venue, only money that arrived, and only the owner’s AI spend', async () => {
    const [venue, other] = [await makeVenue('Brew Lab', 'FREE'), await makeVenue('Other', 'FREE')];
    await seedFoodOrder(venue.venueId, 'T1');
    await seedFoodOrder(venue.venueId, 'T1', { payment: 'PENDING', paidAt: null });
    await seedFoodOrder(other.venueId, 'T1');
    await VenueFootfallHourModel.create({ venue_id: venue.venueId, source_id: new Types.ObjectId(), hour: new Date(), in: 12, out: 9 });
    const call = { task: 'x', model: 'gpt', status: 'SUCCESS', total_tokens: 100 };
    await OpenAiUsageLogModel.create([
      { ...call, module: 'Pods', cost_usd: 0.25, user_id: venue.ownerId },
      { ...call, module: 'Banners', cost_usd: 0.5, user_id: venue.ownerId },
      { ...call, module: 'Pods', cost_usd: 9, user_id: other.ownerId },
    ]);
    expect(await usage(venue, ...around())).toMatchObject({
      qr_orders: 1,
      qr_sales_paise: 18_000,
      pos_bills: 0,
      pos_sales_paise: 0,
      visitors_in: 12,
      visitors_out: 9,
      camera_ai_cost_usd: 0,
      owner_ai: {
        calls: 2,
        tokens: 200,
        cost_usd: 0.75,
        by_area: [
          { area: 'Banners', calls: 1, tokens: 100, cost_usd: 0.5 },
          { area: 'Pods', calls: 1, tokens: 100, cost_usd: 0.25 },
        ],
      },
    });
  });

  it('reads all zeros for a venue that used nothing', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    expect(await usage(venue, ...around())).toMatchObject({ qr_orders: 0, qr_sales_paise: 0, visitors_in: 0, visitors_out: 0, owner_ai: { calls: 0, by_area: [] } });
  });

  it('is closed to the owner, and refuses a backwards, unreadable or too long period', async () => {
    const venue = await makeVenue('Brew Lab', 'FREE');
    const [from, to] = around();
    expect(await refusal(() => usage(venue, from, to, venue.owner))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusal(() => usage(venue, to, from))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => usage(venue, 'yesterday', to))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(() => usage(venue, '2020-01-01', to))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});
