// What stands between a buyer and a wrong charge: the pod is still on, the total
// is the one they saw, the coupon has a use left, and Razorpay really took the
// money. Razorpay is stubbed at its module boundary; pricing, seats, coupons and
// the finalizer are real.
jest.mock('../../razorpay.gateway', () => ({
  getRazorpayKeys: jest.fn(),
  isRazorpayConfigured: jest.fn().mockResolvedValue(true),
  createRazorpayOrder: jest.fn(),
  verifyRazorpaySignature: jest.fn(),
  fetchRazorpayPayment: jest.fn(),
  findCapturedPaymentForOrder: jest.fn(),
}));
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/invoice/invoice.pdf', () => ({ generateInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('pdf')) }));
jest.mock('../../payment.invoice', () => ({ invoiceDataForPayment: jest.fn().mockResolvedValue({}) }));
jest.mock('@modules/crm/marketing/shortLinkJourney.service', () => ({
  shortLinkJourneyService: { attributePayment: jest.fn() },
}));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { PaymentEventModel } from '@modules/finance/failedPayment/paymentEvent.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { createRazorpayOrder, fetchRazorpayPayment, getRazorpayKeys, isRazorpayConfigured, verifyRazorpaySignature } from '../../razorpay.gateway';
import { paymentFinalizer } from '../../payment.finalize';
import { PaymentModel } from '../../payment.model';
import { paymentResolvers } from '../../payment.resolver';
import { paymentService } from '../../payment.service';

const mockOrder = jest.mocked(createRazorpayOrder);
const mockLookup = jest.mocked(fetchRazorpayPayment);
let followUp: jest.SpyInstance;
let seq = 0;

beforeAll(async () => {
  await CoinTransactionModel.init();
});

beforeEach(() => {
  jest.mocked(getRazorpayKeys).mockResolvedValue({ keyId: 'rzp_test_key', keySecret: 'secret' });
  jest.mocked(verifyRazorpaySignature).mockResolvedValue(true);
  mockOrder.mockResolvedValue({ id: 'order_G1' });
  mockLookup.mockReset();
  followUp = jest.spyOn(paymentFinalizer, 'runSideEffects').mockResolvedValue(undefined as never);
});

afterEach(() => followUp.mockRestore());

const seedUser = () =>
  UserModel.create({
    auth: { email: `guard${++seq}@x.com`, is_email_verified: true, phone: { extension: '+91', number: `98765${String(seq).padStart(5, '0')}` } },
    profile: { first_name: 'Asha', last_name: 'Rao' },
    metadata: { status: 'ACTIVE' },
  });

const seedPod = (over: Record<string, unknown> = {}) =>
  PodModel.create({
    pod_id: `guard-pod-${++seq}`,
    pod_title: 'Hike',
    pod_hosts_id: [new Types.ObjectId()],
    club_id: new Types.ObjectId(),
    pod_description: 'Hike',
    pod_date_time: new Date(Date.now() + 86_400_000),
    pod_type: 'PAID',
    pod_amount: 500,
    no_of_spots: 5,
    ...over,
  });

const inputFor = (podId: unknown, over: Record<string, unknown> = {}) => ({
  pod_id: String(podId),
  contact_email: 'asha@x.com',
  contact_phone_extension: '+91',
  contact_phone_number: '9876543210',
  billing: { line1: '1 Road', city: 'Pune', state: 'MH', pincode: '411001' },
  ...over,
});

async function opened(over: Record<string, unknown> = {}) {
  const user = await seedUser();
  const pod = await seedPod();
  const sheet = await paymentService.createRazorpayCheckout(inputFor(pod._id, over), String(user._id));
  const verify = () =>
    paymentService.verifyRazorpayCheckout(
      { payment_doc_id: sheet.payment_doc_id, razorpay_order_id: 'order_G1', razorpay_payment_id: 'pay_G1', razorpay_signature: 'sig' },
      String(user._id)
    );
  const payment = () => PaymentModel.findById(sheet.payment_doc_id).lean();
  return { user, pod, sheet, verify, payment };
}

const gatewaySays = (status: string, order_id = 'order_G1') => ({ id: 'pay_G1', status, order_id }) as never;
const seats = (podId: unknown) => PodMemberModel.countDocuments({ pod_id: podId });

describe('a pod that is not on sale', () => {
  it('is refused at checkout: waiting for its venue, declined by it, or taken down', async () => {
    const user = await seedUser();
    for (const [over, message] of [
      [{ venue_approval_status: 'PENDING' }, 'not confirmed by the venue'],
      [{ venue_approval_status: 'DECLINED' }, 'not confirmed by the venue'],
      [{ is_active: false }, 'not open for booking'],
    ] as const) {
      const pod = await seedPod(over);
      await expect(paymentService.createRazorpayCheckout(inputFor(pod._id), String(user._id))).rejects.toThrow(message);
    }
    expect(mockOrder).not.toHaveBeenCalled();
    const approved = await seedPod({ venue_approval_status: 'APPROVED' });
    await expect(paymentService.createRazorpayCheckout(inputFor(approved._id), String(user._id))).resolves.toMatchObject({ order_id: 'order_G1' });
  });

  it('refunds money captured after the pod was taken down or removed, and books nobody', async () => {
    for (const change of [{ is_active: false }, { venue_approval_status: 'DECLINED' }, { deleted_at: new Date() }]) {
      const { pod, verify, payment } = await opened();
      mockLookup.mockResolvedValue(gatewaySays('captured'));
      await PodModel.collection.updateOne({ _id: pod._id }, { $set: change });
      await expect(verify()).rejects.toThrow();
      expect(await payment()).toMatchObject({ status: 'PENDING', finalize_state: 'FAILED', needs_refund: true });
      expect(await seats(pod._id)).toBe(0);
    }
  });
});

describe('the total the buyer was shown', () => {
  it('opens the order when it matches or is not sent, and refuses it when it moved', async () => {
    const user = await seedUser();
    const pod = await seedPod();
    const open = (expected_total?: number) =>
      paymentService.createRazorpayCheckout(inputFor(pod._id, { expected_total }), String(user._id));
    const { total } = await open();
    await expect(open(total)).resolves.toMatchObject({ total });
    mockOrder.mockClear();
    await expect(open(total - 50)).rejects.toMatchObject({ extensions: { code: 'TOTAL_CHANGED', total } });
    expect(mockOrder).not.toHaveBeenCalled();
  });

  it('reaches the price check through the API, which sells pods only at the server price', async () => {
    const user = await seedUser();
    const pod = await seedPod();
    const ctx = { user: { id: String(user._id), roles: ['USER'] } } as unknown as GraphQLContext;
    const M = paymentResolvers.Mutation;
    const sent = { amount: 1, checkout_url: 'https://mweb.duncit.com/checkout' };
    await expect(M.createRazorpayOrder(undefined, { input: inputFor(pod._id, { ...sent, expected_total: 1 }) }, ctx)).rejects.toMatchObject({
      extensions: { code: 'TOTAL_CHANGED' },
    });
    for (const buy of [M.createRazorpayOrder, M.dummyCheckout]) {
      await expect(buy(undefined, { input: { ...inputFor(null, sent), pod_id: null } }, ctx)).rejects.toThrow('Choose a pod to book');
    }
  });
});

describe('a limited coupon at checkout', () => {
  const seedCoupon = () => CouponModel.create({ code: 'ONE', discount_pct: 10, scope: 'GLOBAL', max_uses: 1 });
  const held = async () => (await CouponModel.findOne({ code: 'ONE' }).select('+holds').lean())?.holds ?? [];

  it('is held for the open order, refused to the next buyer, and counted once paid', async () => {
    await seedCoupon();
    const { verify, payment } = await opened({ coupon_code: 'ONE' });
    expect((await held()).map((h) => h.payment_id)).toEqual([(await payment())?.payment_id]);
    await expect(opened({ coupon_code: 'ONE' })).rejects.toMatchObject({ extensions: { code: 'COUPON_LIMIT_REACHED' } });

    mockLookup.mockResolvedValue(gatewaySays('captured'));
    await verify();
    expect(await CouponModel.findOne({ code: 'ONE' }).lean()).toMatchObject({ used_count: 1 });
    expect(await held()).toEqual([]);
  });

  it('is free again when Razorpay opens no order, and when the booking fails after payment', async () => {
    await seedCoupon();
    mockOrder.mockRejectedValueOnce(new Error('Razorpay is down'));
    await expect(opened({ coupon_code: 'ONE' })).rejects.toThrow('Razorpay is down');
    expect(await held()).toEqual([]);

    const { pod, verify } = await opened({ coupon_code: 'ONE' });
    mockLookup.mockResolvedValue(gatewaySays('captured'));
    await PodModel.updateOne({ _id: pod._id }, { $set: { is_active: false } });
    await expect(verify()).rejects.toThrow();
    expect(await held()).toEqual([]);
    expect(await CouponModel.findOne({ code: 'ONE' }).lean()).toMatchObject({ used_count: 0 });
  });

  it('stays counted when a second finalize fails over a booking already made', async () => {
    await seedCoupon();
    const { sheet, verify, payment } = await opened({ coupon_code: 'ONE' });
    mockLookup.mockResolvedValue(gatewaySays('captured'));
    await verify();
    const read = jest.spyOn(PaymentModel, 'findById').mockImplementationOnce(() => {
      throw new Error('database away');
    });
    await expect(paymentFinalizer.finalizePayment(sheet.payment_doc_id, 'upi')).resolves.toBeUndefined();
    expect(read.mock.results[0].type).toBe('throw');
    read.mockRestore();
    expect(await payment()).toMatchObject({ status: 'SUCCESS', needs_refund: false });
    expect(await CouponModel.findOne({ code: 'ONE' }).lean()).toMatchObject({ used_count: 1 });
  });

  it('is counted for a payment whose account is gone', async () => {
    await seedCoupon();
    const { sheet, payment } = await opened({ coupon_code: 'ONE' });
    await PaymentModel.collection.updateOne({ _id: new Types.ObjectId(sheet.payment_doc_id) }, { $unset: { user_id: '', pod_id: '' } });
    await paymentFinalizer.finalizePayment(sheet.payment_doc_id, 'upi');
    expect((await payment())?.status).toBe('SUCCESS');
    expect(await CouponModel.findOne({ code: 'ONE' }).lean()).toMatchObject({ used_count: 1 });
  });

  it('is counted at once by the test checkout, and not held for a simulated failure', async () => {
    jest.mocked(isRazorpayConfigured).mockResolvedValue(false);
    await seedCoupon();
    const user = await seedUser();
    const pod = await seedPod();
    const failed = await paymentService.dummyCheckout(inputFor(pod._id, { coupon_code: 'ONE', simulate_failure: true }), String(user._id));
    expect(failed.status).toBe('FAILED');
    expect(await held()).toEqual([]);
    const paid = await paymentService.dummyCheckout(inputFor(pod._id, { coupon_code: 'ONE' }), String(user._id));
    expect(paid.status).toBe('SUCCESS');
    expect(await CouponModel.findOne({ code: 'ONE' }).lean()).toMatchObject({ used_count: 1 });
  });
});

describe('asking Razorpay whether it took the money', () => {
  it('books a captured payment, asking with a time limit', async () => {
    const { pod, verify } = await opened();
    mockLookup.mockResolvedValue(gatewaySays('captured'));
    await expect(verify()).resolves.toMatchObject({ status: 'SUCCESS' });
    expect(mockLookup).toHaveBeenCalledTimes(1);
    expect(mockLookup.mock.calls[0][0]).toBe('pay_G1');
    expect(mockLookup.mock.calls[0][2]).toBeGreaterThan(0);
    expect(await seats(pod._id)).toBe(1);
  });

  it('waits a moment for a capture still landing', async () => {
    const { verify } = await opened();
    mockLookup.mockResolvedValueOnce(gatewaySays('authorized')).mockResolvedValueOnce(gatewaySays('captured'));
    await expect(verify()).resolves.toMatchObject({ status: 'SUCCESS' });
  });

  it('books nothing for money only authorized, failed, or paid for another order, and leaves it open for the webhook', async () => {
    for (const answer of [gatewaySays('authorized'), gatewaySays('failed'), gatewaySays('captured', 'order_OTHER')]) {
      const { pod, verify, payment } = await opened();
      mockLookup.mockResolvedValue(answer);
      await expect(verify()).rejects.toMatchObject({ extensions: { code: 'PAYMENT_NOT_CAPTURED' } });
      expect(await payment()).toMatchObject({ status: 'PENDING', finalize_state: 'NOT_STARTED', gateway_ref: 'order_G1' });
      expect(await seats(pod._id)).toBe(0);
    }
    expect(await PaymentEventModel.countDocuments({ type: 'VERIFY_FAILED' })).toBe(3);
  }, 20_000);

  it('still books on the signature when Razorpay does not answer', async () => {
    const { verify } = await opened();
    mockLookup.mockRejectedValue(new Error('timeout'));
    await expect(verify()).resolves.toMatchObject({ status: 'SUCCESS' });
  });
});
