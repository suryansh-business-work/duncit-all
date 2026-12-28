jest.mock('../../productOrder.notify', () => ({
  notifyOrderCancelled: jest.fn().mockResolvedValue(undefined),
  notifyReturnUpdate: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@services/notify/staffAlert', () => ({ alertStaff: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/finance/payment/razorpay.gateway', () => ({
  ...jest.requireActual('@modules/finance/payment/razorpay.gateway'),
  createRazorpayRefund: jest.fn(),
  listRazorpayRefunds: jest.fn(),
}));
jest.mock('@modules/commerce/shiprocket/shiprocket.client', () => ({
  ...jest.requireActual('@modules/commerce/shiprocket/shiprocket.client'),
  withShiprocketAccount: jest.fn((_account: unknown, fn: () => Promise<unknown>) => fn()),
}));
jest.mock('@modules/commerce/shiprocket/shiprocket.shipment', () => ({ accountForOrder: jest.fn().mockResolvedValue(null) }));
jest.mock('@modules/commerce/shiprocket/shiprocket.gateway', () => ({
  cancelOrders: jest.fn(),
  findOrderByChannelId: jest.fn(),
}));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { alertStaff } from '@services/notify/staffAlert';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { coinService } from '@modules/finance/coin/coin.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { createRazorpayRefund, listRazorpayRefunds } from '@modules/finance/payment/razorpay.gateway';
import { PodModel } from '@modules/pods/pod/pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { cancelOrders, findOrderByChannelId } from '@modules/commerce/shiprocket/shiprocket.gateway';
import { PodShopReturnModel } from '@modules/commerce/podShopReturn/podShopReturn.model';
import { podShopReturnService, type ReturnActor } from '@modules/commerce/podShopReturn/podShopReturn.service';
import { notifyOrderCancelled } from '../../productOrder.notify';
import { ProductOrderModel } from '../../productOrder.model';
import { cancelPodShopOrder, openPodShopOrderFilter, refundRequestFor, retryOrderRefund } from '../../productOrder.cancel';
import { claimRefund, retryRefund, sendRefund } from '../../productOrder.refund';
import { resumePodShopRefunds, startPodShopRefundScheduler } from '../../productOrder.refundSweep';

/**
 * A pod-shop order called off, and a pod-shop return paid back, on a database
 * that really has transactions — as production does. Whatever step stops, the
 * buyer is refunded once: never twice, and never not at all.
 */
useReplicaSet();

const send = createRazorpayRefund as jest.Mock;
const list = listRazorpayRefunds as jest.Mock;
const stop = cancelOrders as jest.Mock;
const lookUp = findOrderByChannelId as jest.Mock;
const LATER = () => Date.now() + 20 * 60_000;
let seq = 0;

/** ₹900 paid through Razorpay with 100 coins on top, for ₹1000 of goods. */
async function seed(over: Record<string, unknown> = {}, paid: Record<string, unknown> = {}) {
  seq += 1;
  const buyer = new Types.ObjectId();
  const variant = new Types.ObjectId();
  const product = await InventoryProductModel.create({
    product_name: 'Leash',
    sku: `CXL-${seq}`,
    unit_cost: 500,
    inventory_count: 5,
    variants: [{ _id: variant, sku: `CXL-${seq}-L`, option_values: [{ name: 'Size', value: 'L' }], unit_cost: 500, inventory_count: 5 }],
  });
  const payment = await PaymentModel.create({
    payment_id: `pay-cxl-${seq}`,
    user_id: buyer,
    user_name: 'Asha',
    user_email: 'asha@x.com',
    subtotal: 900,
    total: 900,
    coins_redeemed: 100,
    gateway: 'RAZORPAY',
    status: 'SUCCESS',
    metadata: { razorpay_payment_id: `pay_rzp_cxl_${seq}` },
    ...paid,
  });
  const pod = new Types.ObjectId();
  await PodModel.collection.insertOne({
    _id: pod,
    pod_id: `DPOD-CXL-${seq}`,
    pod_title: 'Dog walk',
    product_requests: [{ product_id: product._id, sold_count: 2 }],
  } as never);
  const order = await ProductOrderModel.create({
    order_no: `ord_cxl_${seq}`,
    channel: 'POD_SHOP',
    payment_id: payment._id,
    buyer_id: buyer,
    buyer_name: 'Asha',
    buyer_email: 'asha@x.com',
    pod_id: pod,
    items_total: 1000,
    total: 1000,
    fulfilment_method: 'SHIP',
    fulfilment_status: 'AWAITING_SHIPMENT',
    line_items: [{ product_id: product._id, variant_id: String(variant), name: 'Leash', qty: 2, unit_cost: 500, gross: 1000 }],
    ...over,
  });
  return { order, payment, product, pod, buyer: String(buyer) };
}
type Seeded = Awaited<ReturnType<typeof seed>>;

const admin = { source: 'ADMIN' as const, actor: 'ops@x.com', reason: '  Out of stock  ' };
const cancel = (s: Seeded, over: Partial<Parameters<typeof cancelPodShopOrder>[1]> = {}) =>
  cancelPodShopOrder(String(s.order._id), { ...admin, ...over });

/** Everything a cancellation moves, read back from the database. */
async function state(s: Seeded) {
  const [order, payment, product, pod, coins] = await Promise.all([
    ProductOrderModel.findById(s.order._id).lean(),
    PaymentModel.findById(s.payment._id).lean(),
    InventoryProductModel.findById(s.product._id).lean(),
    PodModel.collection.findOne({ _id: s.pod } as never),
    coinService.balanceOf(s.buyer),
  ]);
  return {
    status: order!.fulfilment_status,
    cancelled: Boolean(order!.cancelled_at),
    due: Boolean(order!.cancel_due),
    refund: order!.refund.status,
    refunded: payment!.metadata?.refunded_amount ?? 0,
    refundedBy: payment!.metadata?.refund_initiated_by,
    refundIds: payment!.metadata?.razorpay_refund_ids ?? [],
    stock: product!.inventory_count,
    variantStock: product!.variants[0].inventory_count,
    sold: (pod as unknown as { product_requests: { sold_count: number }[] }).product_requests[0].sold_count,
    coins,
  };
}
const UNTOUCHED = { refund: '', refunded: 0, stock: 5, variantStock: 5, sold: 2, coins: 0 };
const SETTLED = {
  status: 'CANCELLED',
  cancelled: true,
  due: false,
  refund: 'PROCESSED',
  refunded: 900,
  refundedBy: 'POD_SHOP_ADMIN_CANCEL',
  stock: 7,
  variantStock: 7,
  sold: 0,
  coins: 100,
};

beforeEach(() => {
  jest.clearAllMocks();
  send.mockImplementation(async ({ receipt }: { receipt: string }) => ({ id: `rfnd_${receipt}` }));
  list.mockResolvedValue([]);
  stop.mockResolvedValue(undefined);
  lookUp.mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());

describe('cancelPodShopOrder', () => {
  it('puts the stock and the coins back, refunds the cash through Razorpay and tells the buyer', async () => {
    const s = await seed();
    const out = await cancel(s);

    expect(await state(s)).toEqual({ ...SETTLED, refundIds: [`rfnd_${s.order.order_no}`] });
    expect(out).toMatchObject({ cancel_reason: 'Out of stock', cancelled_by: 'ADMIN:ops@x.com' });
    expect(out.tracking_events.at(-1)).toMatchObject({ status: 'CANCELLED', note: 'Out of stock' });
    expect(out.refund).toMatchObject({ amount: 900, coins: 100, razorpay_refund_id: `rfnd_${s.order.order_no}` });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ paymentId: s.payment.metadata?.razorpay_payment_id, amountPaise: 90_000, receipt: s.order.order_no })
    );
    // A first send has nothing to look for at Razorpay.
    expect(list).not.toHaveBeenCalled();
    expect(notifyOrderCancelled).toHaveBeenCalledTimes(1);
  });

  it('refunds once when two people cancel at the same moment', async () => {
    const s = await seed();
    const presses = await Promise.allSettled([cancel(s), cancel(s, { source: 'BRAND' })]);

    expect(presses.filter((p) => p.status === 'fulfilled')).toHaveLength(1);
    expect(await state(s)).toMatchObject({ refund: 'PROCESSED', refunded: 900, stock: 7, coins: 100 });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps the deletion request that asked for it on the order', async () => {
    const s = await seed();
    const id = new Types.ObjectId();
    const out = await cancel(s, { source: 'DELETION', deletionRequest: { id, no: 'DEL-9' } });
    expect(out).toMatchObject({ deletion_request_no: 'DEL-9', refund: { initiated_by: 'POD_SHOP_DELETION_CANCEL' } });
    expect(String(out.deletion_request_id)).toBe(String(id));
  });

  it('skips a line with no units, and a pod that never sold the product', async () => {
    const s = await seed({ pod_id: null });
    const [line] = s.order.toObject().line_items;
    await ProductOrderModel.collection.updateOne(
      { _id: s.order._id } as never,
      { $set: { line_items: [{ ...line, variant_id: '' }, { product_id: s.product._id, name: 'Free', qty: 0 }] } } as never
    );
    await cancel(s);
    expect(await state(s)).toMatchObject({ stock: 7, variantStock: 5, sold: 2 });
  });

  it('refuses without a reason, an unknown order, a pet-store order and one already handed over', async () => {
    const s = await seed();
    await expect(cancel(s, { reason: '   ' })).rejects.toThrow(/reason/i);
    await expect(cancelPodShopOrder('nope', admin)).rejects.toThrow('Order not found');
    await expect(cancelPodShopOrder(String(new Types.ObjectId()), admin)).rejects.toThrow('Order not found');
    await expect(cancel(await seed({ channel: 'PET_STORE' }))).rejects.toThrow(/E-Commerce portal/);
    await expect(cancel(await seed({ fulfilment_status: 'DELIVERED' }))).rejects.toThrow('already delivered or cancelled');
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false, status: 'AWAITING_SHIPMENT' });
  });

  it('stops a brand once the courier has the parcel, but lets the team go on', async () => {
    const s = await seed({ fulfilment_status: 'SHIPPED' });
    await expect(cancel(s, { source: 'BRAND' })).rejects.toThrow(/courier already has/);
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false });
    await cancel(s);
    expect(await state(s)).toMatchObject(SETTLED);
  });

  it.each(['CANCELLED', 'RTO_DELIVERED'])('gives the buyer their money for an order the courier reported %s', async (status) => {
    const s = await seed({ fulfilment_status: status, shiprocket: { order_id: '7300009' } });
    await cancel(s);
    expect(await state(s)).toMatchObject(SETTLED);
    expect(stop).not.toHaveBeenCalled();
  });

  it('still counts an order the courier closed as closed for a deletion check', () => {
    expect(openPodShopOrderFilter({ pod_id: 'p' })).toMatchObject({
      channel: 'POD_SHOP',
      cancelled_at: null,
      pod_id: 'p',
      fulfilment_status: { $nin: expect.arrayContaining(['DELIVERED', 'CANCELLED', 'RTO_DELIVERED']) },
    });
  });
});

describe('the courier', () => {
  const shipped = (status: string) => seed({ fulfilment_status: status, shiprocket: { order_id: '7300001', awb: 'AWB9' } });

  it('is stopped before anything moves, and a refusal leaves the order as it was', async () => {
    const s = await shipped('AWB_ASSIGNED');
    stop.mockRejectedValueOnce(new Error('SR down'));
    await expect(cancel(s)).rejects.toThrow(/left as it was|left as it is: SR down/);
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, status: 'AWB_ASSIGNED', cancelled: false, due: false });
    expect(send).not.toHaveBeenCalled();

    await cancel(s);
    expect(await state(s)).toMatchObject(SETTLED);
  });

  it('refusing because the shipment is cancelled already does not hold the refund up', async () => {
    const s = await shipped('AWB_ASSIGNED');
    stop.mockRejectedValueOnce(new Error('Order is already cancelled'));
    lookUp.mockResolvedValueOnce({ order_id: '7300001', shipment_id: '1', status: 'CANCELED' });
    await cancel(s);
    expect(lookUp).toHaveBeenCalledWith(s.order.order_no);
    expect(await state(s)).toMatchObject(SETTLED);
  });

  it('that cannot be asked how the shipment stands counts as a refusal', async () => {
    const s = await shipped('PENDING');
    stop.mockRejectedValueOnce(new Error('SR down'));
    lookUp.mockRejectedValueOnce(new Error('SR down too'));
    await expect(cancel(s)).rejects.toThrow('SR down');
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false });
  });

  it('that already has the parcel leaves a warning, and the buyer is refunded all the same', async () => {
    const s = await shipped('SHIPPED');
    stop.mockRejectedValueOnce(new Error('too late'));
    const out = await cancel(s);
    expect(out.notes.at(-1)).toMatchObject({ by_name: 'System', text: expect.stringMatching(/AWB9.*SHIPPED.*return to origin/) });
    expect(await state(s)).toMatchObject(SETTLED);
  });
});

describe('a cancellation cut off half way', () => {
  it('moves nothing when the refund cannot be written, and the sweep finishes it once', async () => {
    const s = await seed();
    jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
    await expect(cancel(s)).rejects.toThrow('ledger down');
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, status: 'AWAITING_SHIPMENT', cancelled: true, due: true });

    // Too fresh to be called abandoned.
    expect(await resumePodShopRefunds()).toBe(0);
    expect(await resumePodShopRefunds(LATER())).toBe(1);
    expect(await state(s)).toMatchObject(SETTLED);
    expect(await resumePodShopRefunds(LATER())).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('is finished once when the late request and the sweep both get there', async () => {
    const s = await seed();
    jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
    await expect(cancel(s)).rejects.toThrow('ledger down');
    await Promise.all([resumePodShopRefunds(LATER()), resumePodShopRefunds(LATER())]);
    expect(await state(s)).toMatchObject(SETTLED);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('tells Finance when the courier refuses it later, and gives the order back', async () => {
    const s = await seed({ shiprocket: { order_id: '7300002' } });
    jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
    await expect(cancel(s)).rejects.toThrow('ledger down');
    stop.mockRejectedValueOnce(new Error('SR down'));

    expect(await resumePodShopRefunds(LATER())).toBe(0);
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false, due: false });
    expect(alertStaff).toHaveBeenCalledWith(
      expect.objectContaining({ desk: 'FINANCE', title: `Order not cancelled: ${s.order.order_no}` })
    );
  });

  it('adopts the refund Razorpay already made when the server stopped before writing the answer', async () => {
    const s = await seed();
    const write = ProductOrderModel.updateOne.bind(ProductOrderModel);
    // The third write is the answer: after the claim's own and its refund record.
    jest.spyOn(ProductOrderModel, 'updateOne').mockImplementation(((filter: object, update: { $set?: Record<string, unknown> }, options?: object) => {
      if (update.$set?.['refund.status'] === 'PROCESSED') throw new Error('server stopped');
      return write(filter, update, options);
    }) as never);
    await expect(cancel(s)).rejects.toThrow('server stopped');
    jest.restoreAllMocks();
    expect(await state(s)).toMatchObject({ refund: 'PENDING', refunded: 900, refundIds: [], stock: 7, coins: 100 });

    list.mockResolvedValue([{ id: 'rfnd_first', receipt: s.order.order_no }]);
    expect(await resumePodShopRefunds()).toBe(0);
    expect(await resumePodShopRefunds(LATER())).toBe(0);
    // Razorpay is only asked again once the retry's own window has passed.
    await ProductOrderModel.updateOne({ _id: s.order._id }, { $set: { 'refund.attempted_at': new Date(0) } });
    expect(await resumePodShopRefunds()).toBe(1);
    expect(await state(s)).toMatchObject({ ...SETTLED, refundIds: ['rfnd_first'] });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('never starts a second loop under test', () => {
    expect(startPodShopRefundScheduler()()).toBeUndefined();
  });
});

describe('a refund Razorpay refuses', () => {
  const refuse = async () => {
    const s = await seed({}, { user_name: 'Meera' });
    send.mockRejectedValueOnce(new Error('Insufficient balance'));
    await cancel(s);
    return s;
  };

  it('leaves the cancellation done, flags a manual payout and alerts Finance', async () => {
    const s = await refuse();
    expect(await state(s)).toMatchObject({
      ...SETTLED,
      refund: 'FAILED',
      refundedBy: 'POD_SHOP_ADMIN_CANCEL:MANUAL_PAYOUT',
    });
    expect(alertStaff).toHaveBeenCalledWith(
      expect.objectContaining({
        desk: 'FINANCE',
        lines: expect.arrayContaining(['Gateway said: Insufficient balance']),
        refusedRefund: {
          entityId: String(s.payment._id),
          reference: s.order.order_no,
          path: `/payment-logs/${String(s.payment._id)}`,
          amount: 900,
          reason: 'Insufficient balance',
          name: 'Meera',
        },
      })
    );
  });

  it('is sent again from the order, clearing the flag, without paying the coins or Finance twice', async () => {
    const s = await refuse();
    await retryOrderRefund(String(s.order._id));
    expect(await state(s)).toMatchObject({ ...SETTLED, refundIds: [`rfnd_${s.order.order_no}`] });
    // The first try may have reached Razorpay after all, so it is looked for first.
    expect(list).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('keeps the flag when the retry is refused too', async () => {
    const s = await refuse();
    send.mockRejectedValueOnce(new Error('still no'));
    expect((await retryOrderRefund(String(s.order._id))).refund).toMatchObject({ status: 'FAILED', error: 'still no' });
    expect((await state(s)).refundedBy).toBe('POD_SHOP_ADMIN_CANCEL:MANUAL_PAYOUT');
  });

  it('can only be retried on a cancelled order that exists, by the desk that started it or the team', async () => {
    const s = await seed();
    await expect(retryOrderRefund(String(s.order._id))).rejects.toThrow('Only a cancelled order');
    await expect(retryOrderRefund('bad')).rejects.toThrow('Order not found');
    await expect(retryOrderRefund(String(new Types.ObjectId()))).rejects.toThrow('Order not found');
    const old = await seed({ fulfilment_status: 'CANCELLED', cancelled_at: new Date(), refund: { status: 'FAILED', amount: 900 } });
    await retryOrderRefund(String(old.order._id));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ receipt: old.order.order_no }));
  });
});

describe('claimRefund and sendRefund', () => {
  const request = (s: Seeded) => refundRequestFor(s.order, 'why', 'BY');

  it('record a payment that never went through Razorpay, or had nothing to send, without calling it', async () => {
    const cash = await seed({}, { gateway: 'DUMMY' });
    await cancel(cash);
    expect(await state(cash)).toMatchObject({ refund: 'RECORDED', refunded: 900, coins: 100 });
    const coinsOnly = await seed({ total: 100 }, { total: 0, subtotal: 0 });
    await cancel(coinsOnly);
    expect(await state(coinsOnly)).toMatchObject({ refund: 'RECORDED', refunded: 0, coins: 100 });
    const noId = await seed({}, { metadata: {} });
    await cancel(noId);
    expect(await state(noId)).toMatchObject({ refund: 'RECORDED', refunded: 900 });
    expect(send).not.toHaveBeenCalled();
  });

  it('start a refund once, also on an order older than the refund record', async () => {
    const s = await seed();
    await ProductOrderModel.collection.updateOne({ _id: s.order._id } as never, { $unset: { refund: 1 } } as never);
    expect(await claimRefund(s.order, request(s), ProductOrderModel)).toBe(true);
    expect(await claimRefund(s.order, request(s), ProductOrderModel)).toBe(false);
    expect(await state(s)).toMatchObject({ refund: 'PENDING', refunded: 900, coins: 100 });
  });

  it('say so when the payment behind the order is gone', async () => {
    const s = await seed();
    await PaymentModel.deleteOne({ _id: s.payment._id });
    const out = await cancel(s);
    expect(out.refund).toMatchObject({ status: 'FAILED', error: 'The payment behind this order was not found' });
    const again = await retryRefund(out, request(s), ProductOrderModel);
    expect(again).toMatchObject({ status: 'FAILED', error: 'The payment behind this order was not found' });
    expect((await ProductOrderModel.findById(s.order._id))?.refund.status).toBe('FAILED');
    expect(send).not.toHaveBeenCalled();
  });

  it('leave a refund that is not waiting alone', async () => {
    const s = await seed();
    const done = await cancel(s);
    await sendRefund(done, request(s), ProductOrderModel);
    await retryRefund(done, request(s), ProductOrderModel);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('a pod-shop return', () => {
  const staff: ReturnActor = { kind: 'STAFF', userId: String(new Types.ObjectId()), label: 'products@x.com' };
  const delivered = () => seed({ fulfilment_status: 'DELIVERED', delivered_at: new Date() });

  async function received() {
    const s = await delivered();
    const ret = await PodShopReturnModel.create({
      return_no: `RET-X${seq}`,
      order_id: s.order._id,
      order_no: s.order.order_no,
      payment_id: s.payment._id,
      buyer_id: s.order.buyer_id,
      items: [{ product_id: s.product._id, qty: 1, unit_cost: 500 }],
      reason: 'Broken',
      gross: 500,
      status: 'RECEIVED',
    });
    return { ...s, ret };
  }
  const money = async (s: Awaited<ReturnType<typeof received>>) => {
    const ret = await PodShopReturnModel.findById(s.ret._id).lean();
    const { refunded, coins, stock } = await state(s);
    return { status: ret!.status, refund: ret!.refund.status, refunded, coins, stock };
  };

  it('gives half back for half the goods, once, however often it is pressed', async () => {
    const s = await received();
    const presses = await Promise.allSettled([1, 2].map(() => podShopReturnService.refund(staff, String(s.ret._id))));
    expect(presses.filter((p) => p.status === 'fulfilled')).toHaveLength(1);
    expect(await money(s)).toEqual({ status: 'REFUNDED', refund: 'PROCESSED', refunded: 450, coins: 50, stock: 6 });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('stays received, shelf and all, when the refund cannot be written', async () => {
    const s = await received();
    jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
    await expect(podShopReturnService.refund(staff, String(s.ret._id))).rejects.toThrow('ledger down');
    expect(await money(s)).toEqual({ status: 'RECEIVED', refund: '', refunded: 0, coins: 0, stock: 5 });

    await podShopReturnService.refund(staff, String(s.ret._id));
    expect(await money(s)).toMatchObject({ status: 'REFUNDED', refunded: 450, stock: 6 });
  });

  it('is sent by the sweep when the server stopped before Razorpay was asked', async () => {
    const s = await received();
    await claimRefund(
      s.ret,
      { paymentId: s.payment._id, gross: 500, receipt: s.ret.return_no, reason: 'Return', initiatedBy: 'POD_SHOP_RETURN' },
      PodShopReturnModel
    );
    await PodShopReturnModel.updateOne({ _id: s.ret._id }, { $set: { 'refund.attempted_at': new Date(0) } });
    expect(await resumePodShopRefunds()).toBe(1);
    expect(await money(s)).toMatchObject({ refund: 'PROCESSED', refunded: 450, coins: 50 });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('cannot take the same units twice when it is asked for twice at once', async () => {
    const s = await delivered();
    await ProductOrderModel.updateOne({ _id: s.order._id }, { $set: { 'line_items.0.return_window_days': 7 } });
    const { product_id, variant_id } = s.order.line_items[0];
    const ask = () =>
      podShopReturnService.request(s.buyer, {
        order_id: String(s.order._id),
        items: [{ product_id: String(product_id), variant_id, qty: 2 }],
        reason: 'Broken',
      });
    const asked = await Promise.allSettled([ask(), ask()]);
    expect(asked.filter((p) => p.status === 'fulfilled')).toHaveLength(1);
    expect(await PodShopReturnModel.countDocuments({ order_id: s.order._id })).toBe(1);
  });
});
