jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: { send: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEach: jest.fn().mockResolvedValue([]), notifyEvent: jest.fn().mockResolvedValue({ status: 'SENT' }),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@services/notify/staffAlert', () => ({ alertStaff: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/engagement/notification/notification.service', () => ({ notificationService: { create: jest.fn().mockResolvedValue({}) } }));

import mongoose, { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { UserModel } from '@modules/access/user/user.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { productOrderService } from '@modules/commerce/productOrder/productOrder.service';
import { getLeaderboardSettings } from '@modules/engagement/leaderboard/leaderboard.model';
import { leaderboardService } from '@modules/engagement/leaderboard/leaderboard.service';
import { coinService } from '@modules/finance/coin/coin.service';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { couponService } from '@modules/finance/coupon/coupon.service';
import { GiftCardModel } from '@modules/finance/giftcard/giftcard.model';
import { giftcardService } from '@modules/finance/giftcard/giftcard.service';
import { GiftCardDesignModel } from '@modules/finance/giftcardOrder/giftCardDesign.model';
import { giftCardOrderService } from '@modules/finance/giftcardOrder/giftCardOrder.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { podMemberService } from '@modules/pods/podMember/podMember.service';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { ticketService } from '@modules/pods/ticket/ticket.service';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { RentalBookingModel } from '@modules/venues/venueRental/rentalBooking.model';
import { paymentFinalizer } from '../../payment.finalize';
import { PaymentModel } from '../../payment.model';

/**
 * One booking that uses everything checkout can do, broken after each step in
 * turn. Every step runs for real and THEN fails, so its own writes are there to
 * be undone, on a database that really has transactions — as production does.
 */
useReplicaSet();

let seq = 0;

async function buyer() {
  const user = await UserModel.create({ auth: { email: `aon${++seq}@x.com` }, profile: { first_name: 'Asha', last_name: 'Rao' } });
  await coinService.adminAdjust({ userId: String(user._id), adminId: String(new Types.ObjectId()), direction: 'GRANT', coins: 200, reason: 'Opening coins' });
  return user;
}

/** Two seats, a leash, a rented speaker, a coupon and 100 coins, paid with ₹900. */
async function booking() {
  const user = await buyer();
  const product = await InventoryProductModel.create({ product_name: 'Leash', sku: `AON-${seq}`, unit_cost: 100, inventory_count: 5 });
  const venue = await VenueModel.create({
    owner_user_id: new Types.ObjectId(),
    venue_name: 'Chai Corner',
    status: 'APPROVED',
    owner_email: 'owner@x.com',
    offers_rentals: true,
    rental_items: [{ name: 'Speaker', rate: 50, unit: 'SLOT', stock: 3 }],
  });
  const pod = await PodModel.create({
    pod_id: `aon-${seq}`,
    pod_title: 'Dog walk',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    venue_id: venue._id,
    venue_approval_status: 'APPROVED',
    pod_description: 'd',
    pod_type: 'PAID',
    pod_amount: 400,
    pod_date_time: new Date(Date.now() + 86_400_000),
    no_of_spots: 5,
    is_active: true,
  });
  const item = String(venue.rental_items?.[0]._id);
  await CouponModel.create({ code: `AON${seq}`, discount_pct: 10, scope: 'GLOBAL', max_uses: 5 });
  const payment = await PaymentModel.create({
    payment_id: `PAY-AON-${seq}`,
    user_id: user._id,
    user_name: 'Asha Rao',
    user_email: `aon${seq}@x.com`,
    target_type: 'POD',
    pod_id: pod._id,
    description: 'Pod booking',
    subtotal: 1000,
    total: 900,
    coins_redeemed: 100,
    coupon_code: `AON${seq}`,
    gateway: 'RAZORPAY',
    metadata: {
      seats: 2,
      razorpay_payment_id: `pay_aon_${seq}`,
      product_lines: [{ product_id: String(product._id), name: 'Leash', quantity: 2, unit_cost: 100, gross: 200, fulfilment_method: 'PICKUP' }],
      rental_venue_id: String(venue._id),
      rental_lines: [{ item_id: item, name: 'Speaker', unit: 'SLOT', rate: 50, units: 1, quantity: 1, rent: 50, deposit: 0 }],
    },
  });
  return { payment, user, pod, product };
}

/** The records of a failure itself: the payment marked for its refund, its case, and the settings row that counts invoice numbers. */
const ABOUT_THE_FAILURE = new Set(['payments', 'failedpaymentcases', 'paymentevents', 'financesettings']);

/** The whole database, except what records the failure. Freeing the coupon's use touches the time on its row and nothing else. */
async function everything() {
  const db = mongoose.connection.db!;
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map(({ name }) => name).filter((name) => !ABOUT_THE_FAILURE.has(name));
  const rows = await Promise.all(names.map(async (name) => [name, await db.collection(name).find({}, { projection: { updated_at: 0 } }).sort({ _id: 1 }).toArray()] as const));
  return Object.fromEntries(rows.filter(([, docs]) => docs.length > 0));
}

/** The step does its work, and then the server hits a problem. */
function breakAfter<T extends object>(owner: T, method: keyof T & string) {
  const real = (owner[method] as (...args: unknown[]) => Promise<unknown>).bind(owner);
  let ran = false;
  const spy = jest.spyOn(owner as never, method as never).mockImplementation((async (...args: unknown[]) => {
    await real(...args);
    ran = true;
    throw new Error(`stopped after ${method}`);
  }) as never);
  return { spy, ran: () => ran };
}

// A settings row is made the first time it is read; a live database has it already.
beforeEach(async () => {
  await getLeaderboardSettings();
});
afterEach(() => jest.restoreAllMocks());

const STEPS: [string, () => ReturnType<typeof breakAfter>][] = [
  ['the seats and the booking', () => breakAfter(podMemberService, 'createPaidMembership')],
  ['the ticket', () => breakAfter(ticketService, 'ensureForMembership')],
  ['the leaderboard points', () => breakAfter(leaderboardService, 'awardPodJoin')],
  ['the product order and its stock', () => breakAfter(productOrderService, 'createFromPayment')],
  ['the rented item', () => breakAfter(RentalBookingModel, 'create')],
  ['the coins spent', () => breakAfter(coinService, 'redeemForPayment')],
  ['the coins earned', () => breakAfter(coinService, 'creditForPayment')],
  ['the coupon', () => breakAfter(couponService, 'recordRedemption')],
];

describe('a booking that fails half way', () => {
  it.each(STEPS)('leaves nothing behind when it stops after %s', async (_name, breakStep) => {
    const { payment } = await booking();
    const before = await everything();
    const broken = breakStep();

    await expect(paymentFinalizer.finalizePayment(String(payment._id), 'Razorpay')).rejects.toThrow('stopped after');

    expect(broken.ran()).toBe(true);
    expect(await everything()).toEqual(before);
    expect(await PaymentModel.findById(payment._id).lean()).toMatchObject({
      status: 'PENDING',
      finalize_state: 'FAILED',
      needs_refund: true,
      invoice_no: null,
      coins_earned: 0,
    });
  });

  it('is made whole when nothing fails: every step is there, once', async () => {
    const { payment, user, pod, product } = await booking();

    await paymentFinalizer.finalizePayment(String(payment._id), 'Razorpay');

    const paid = await PaymentModel.findById(payment._id).lean().orFail();
    expect(paid).toMatchObject({ status: 'SUCCESS', finalize_state: 'CORE_DONE', needs_refund: false });
    expect(await PodMemberModel.find({ payment_id: payment._id }).lean()).toMatchObject([{ status: 'JOINED', seats: 2 }]);
    expect(await TicketModel.countDocuments({ user_id: user._id })).toBe(1);
    expect(await ProductOrderModel.countDocuments({ payment_id: payment._id })).toBe(1);
    expect((await InventoryProductModel.findById(product._id).lean())?.inventory_count).toBe(3);
    expect(await RentalBookingModel.find({ payment_doc_id: payment._id }).lean()).toMatchObject([{ quantity: 1 }]);
    expect((await CouponModel.findOne({ code: payment.coupon_code }).lean())?.used_count).toBe(1);
    expect(await coinService.balanceOf(String(user._id))).toBe(100 + paid.coins_earned);
    expect((await PodModel.findById(pod._id).lean())?.pod_attendees.map(String)).toEqual([String(user._id)]);
  });
});

describe('a gift card purchase that fails half way', () => {
  it('leaves no card and no paid order', async () => {
    const user = await buyer();
    await GiftCardDesignModel.create({
      name: 'Diwali',
      front_image_url: 'https://ik.imagekit.io/duncit/front.png',
      back_image_url: 'https://ik.imagekit.io/duncit/back.png',
      is_default: true,
    });
    const facts = await giftcardService.purchaseFacts({ amount: 500, quantity: 2 });
    const payment = await PaymentModel.create({
      payment_id: `PAY-AON-GC-${seq}`,
      user_id: user._id,
      user_name: 'Asha Rao',
      user_email: `aon${seq}@x.com`,
      target_type: 'GIFT_CARD',
      description: 'Gift card',
      subtotal: 1000,
      total: 1000,
      gateway: 'RAZORPAY',
      metadata: { gift_card: facts },
    });
    await giftCardOrderService.createForPayment(payment, facts);
    const before = await everything();
    const broken = breakAfter(giftCardOrderService, 'onPaid');

    await expect(paymentFinalizer.finalizePayment(String(payment._id), 'Razorpay')).rejects.toThrow('stopped after onPaid');

    expect(broken.ran()).toBe(true);
    expect(await everything()).toEqual(before);
    expect(await GiftCardModel.countDocuments()).toBe(0);
    expect((await PaymentModel.findById(payment._id).lean())?.needs_refund).toBe(true);
  });
});
