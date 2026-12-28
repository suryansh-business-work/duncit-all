jest.mock('../../store.emails', () => ({
  mailOrderUpdate: jest.fn().mockResolvedValue(undefined),
  mailReturnUpdate: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../store.whatsapp', () => ({ whatsappOrderUpdate: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/notify/staffAlert', () => ({ alertStaff: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/commerce/shiprocket/shiprocket.returns', () => ({ bookReturnPickup: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@modules/commerce/shiprocket/shiprocket.gateway', () => ({
  ...jest.requireActual('@modules/commerce/shiprocket/shiprocket.gateway'),
  cancelOrders: jest.fn(),
  findOrderByChannelId: jest.fn(),
}));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import type { GraphQLContext } from '@context';
import { alertStaff } from '@services/notify/staffAlert';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { coinService } from '@modules/finance/coin/coin.service';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { ProductOrderModel, type FulfilmentStatus } from '@modules/commerce/productOrder/productOrder.model';
import { productOrderService } from '@modules/commerce/productOrder/productOrder.service';
import { cancelOrders, findOrderByChannelId } from '@modules/commerce/shiprocket/shiprocket.gateway';
import { mailOrderUpdate } from '../../store.emails';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreReturnModel } from '../../storeReturn.model';
import { StoreSettingsModel } from '../../storeSettings.model';
import { afterStoreStatusChange, storeOrderService as orders } from '../../store.order.service';
import { storeReturnService as returns } from '../../store.return.service';
import { storeShippingService as shipping } from '../../store.shipping.service';

/**
 * A pet-store order called off, brought back, collected in cash or returned, on
 * a database that really has transactions — as production does. Whatever step
 * stops, and however many people press the button, the money moves once.
 */
useReplicaSet();

const stop = cancelOrders as jest.Mock;
const lookUp = findOrderByChannelId as jest.Mock;
const LATER = () => Date.now() + 20 * 60_000;
const staff = { user: { id: 'staff-1', email: 'staff@x.com', roles: ['ECOMM_STORE_MANAGER'] } } as unknown as GraphQLContext;
let seq = 0;

/** ₹850 paid with 100 coins and a ₹50 coupon on top, for ₹1000 of goods. */
async function seed(over: Record<string, unknown> = {}, paid: Record<string, unknown> = {}) {
  seq += 1;
  const buyer = new Types.ObjectId();
  const product = await StoreProductModel.create({
    product_name: 'Leash',
    sku: `MON-${seq}`,
    unit_cost: 500,
    inventory_count: 5,
    status: 'PUBLISHED',
    store: { slug: `leash-${seq}`, title: 'Leash', sold_count: 2 },
  });
  const payment = await PaymentModel.create({
    payment_id: `pay-mon-${seq}`,
    user_id: buyer,
    user_name: 'Asha',
    user_email: 'asha@x.com',
    subtotal: 850,
    total: 850,
    coins_redeemed: 100,
    target_type: 'PRODUCT',
    gateway: 'RAZORPAY',
    status: 'SUCCESS',
    ...paid,
  });
  const order = await ProductOrderModel.create({
    order_no: `PET-MON-${seq}`,
    channel: 'PET_STORE',
    payment_id: payment._id,
    buyer_id: buyer,
    buyer_name: 'Asha',
    buyer_email: 'asha@x.com',
    items_total: 1000,
    discount_total: 150,
    coins_share: 100,
    total: 1000,
    fulfilment_method: 'SHIP',
    fulfilment_status: 'AWAITING_SHIPMENT',
    line_items: [{ product_id: product._id, name: 'Leash', qty: 2, unit_cost: 500, gross: 1000 }],
    ...over,
  });
  return { order, payment, product, buyer: String(buyer), id: String(order._id) };
}
type Seeded = Awaited<ReturnType<typeof seed>>;

const ctxOf = (s: Seeded) => ({ user: { id: s.buyer, email: 'asha@x.com', roles: [] } }) as unknown as GraphQLContext;
const byStaff = (s: Seeded, mode: 'ORIGINAL' | 'COINS' = 'ORIGINAL') => orders.adminCancel(staff, s.id, ' Out of stock ', mode);
const byBuyer = (s: Seeded) => orders.cancelMine(ctxOf(s), s.order.order_no, '');
const ledgerDown = () => jest.spyOn(CoinTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
const won = (all: PromiseSettledResult<unknown>[]) => all.filter((p) => p.status === 'fulfilled').length;

async function state(s: Seeded) {
  const [order, payment, product, coins] = await Promise.all([
    ProductOrderModel.findById(s.order._id).lean(),
    PaymentModel.findById(s.payment._id).lean(),
    StoreProductModel.findById(s.product._id).lean(),
    coinService.balanceOf(s.buyer),
  ]);
  return {
    status: order!.fulfilment_status,
    cancelled: Boolean(order!.cancelled_at),
    due: Boolean(order!.cancel_due),
    refund: order!.refund.status,
    refunded: payment!.metadata?.refunded_amount ?? 0,
    payment: payment!.status,
    stock: product!.inventory_count,
    sold: product!.store.sold_count,
    coins,
  };
}
const UNTOUCHED = { refund: '', refunded: 0, payment: 'SUCCESS', stock: 5, sold: 2, coins: 0 };
const SETTLED = {
  status: 'CANCELLED',
  cancelled: true,
  due: false,
  refund: 'RECORDED',
  refunded: 850,
  payment: 'REFUNDED',
  stock: 7,
  sold: 0,
  coins: 100,
};

beforeEach(async () => {
  jest.clearAllMocks();
  stop.mockResolvedValue(undefined);
  lookUp.mockResolvedValue(null);
  await StoreSettingsModel.updateOne(
    { singleton_key: 'store' },
    { $set: { returns_enabled: true, return_window_days: 7, restock_on_cancel: true } },
    { upsert: true, setDefaultsOnInsert: true }
  );
});
afterEach(() => jest.restoreAllMocks());

describe('cancelling', () => {
  it('gives back the cash, the coins and the stock, and tells the buyer', async () => {
    const s = await seed();
    const out = await byStaff(s);
    expect(await state(s)).toEqual(SETTLED);
    expect(out).toMatchObject({ fulfilment_status: 'CANCELLED', cancel_reason: 'Out of stock', cancelled_by: 'ADMIN:staff@x.com' });
    expect((await ProductOrderModel.findById(s.id))!.refund).toMatchObject({ amount: 850, coins: 100, initiated_by: 'STORE_ADMIN_CANCEL', finance_recorded: true });
    expect(mailOrderUpdate).toHaveBeenCalledTimes(1);
  });

  it('names the member of staff by their id when their account has no email', async () => {
    const s = await seed();
    const nameless = { user: { id: 'staff-2', email: null, roles: ['ECOMM_STORE_MANAGER'] } } as unknown as GraphQLContext;
    expect(await orders.adminCancel(nameless, s.id, 'Out of stock', 'ORIGINAL')).toMatchObject({ cancelled_by: 'ADMIN:staff-2' });
  });

  it('refunds once when the buyer and the team cancel at the same moment', async () => {
    const s = await seed();
    expect(won(await Promise.allSettled([byBuyer(s), byStaff(s), byStaff(s, 'COINS')]))).toBe(1);
    const { refunded, coins, stock } = await state(s);
    // Either the cash went back, or it came back as coins: never both.
    expect(refunded + coins).toBe(950);
    expect(stock).toBe(7);
  });

  it('gives the cash back as coins when staff choose that', async () => {
    const s = await seed();
    await byStaff(s, 'COINS');
    expect(await state(s)).toMatchObject({ ...SETTLED, refunded: 0, payment: 'SUCCESS', coins: 950 });
  });

  it('gives a guest their money back, and no coins', async () => {
    const s = await seed({ buyer_id: null }, { user_id: null });
    await byStaff(s, 'COINS');
    expect(await state(s)).toMatchObject({ refunded: 850, coins: 0, refund: 'RECORDED' });
  });

  it('keeps the shelf as it is when the store does not restock', async () => {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { restock_on_cancel: false } });
    const s = await seed();
    await byBuyer(s);
    expect(await state(s)).toMatchObject({ ...SETTLED, stock: 5, sold: 2 });
    expect((await ProductOrderModel.findById(s.id))!.cancel_reason).toBe('Cancelled');
  });

  it('closes an order whose payment is gone without inventing a refund', async () => {
    const s = await seed();
    await PaymentModel.deleteOne({ _id: s.payment._id });
    await byStaff(s);
    expect(await ProductOrderModel.findById(s.id).lean()).toMatchObject({ fulfilment_status: 'CANCELLED', refund: { status: '' } });
  });

  it('moves nothing when the money cannot be written, and the sweep finishes it once', async () => {
    const s = await seed();
    ledgerDown();
    await expect(byStaff(s)).rejects.toThrow('ledger down');
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, status: 'AWAITING_SHIPMENT', cancelled: true, due: true });

    expect(await orders.resumeSettlements()).toBe(0);
    await Promise.all([orders.resumeSettlements(LATER()), orders.resumeSettlements(LATER())]);
    expect(await state(s)).toEqual(SETTLED);
    expect(await orders.resumeSettlements(LATER())).toBe(0);
  });

  it('lets staff refund an order the courier cancelled on its own, which the buyer cannot do', async () => {
    const s = await seed({ fulfilment_status: 'CANCELLED', shiprocket: { order_id: '7300009' } });
    await expect(byBuyer(s)).rejects.toThrow('already cancelled');
    await byStaff(s);
    expect(stop).not.toHaveBeenCalled();
    expect(await state(s)).toEqual(SETTLED);
    await expect(byStaff(s)).rejects.toThrow('already cancelled');
  });

  it('refuses an order that moved on between the reading and the claim', async () => {
    const s = await seed();
    const stale = await ProductOrderModel.findById(s.id);
    await ProductOrderModel.updateOne({ _id: s.id }, { $set: { fulfilment_status: 'SHIPPED' } });
    jest.spyOn(ProductOrderModel, 'findOne').mockResolvedValueOnce(stale as never);
    await expect(byStaff(s)).rejects.toThrow('This order has just changed');
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false });
  });
});

describe('the courier', () => {
  const booked = () => seed({ fulfilment_status: 'AWB_ASSIGNED', shiprocket: { order_id: '7300001' } });

  it('refusing leaves the order exactly as it was', async () => {
    const s = await booked();
    stop.mockRejectedValueOnce(new Error('SR down'));
    lookUp.mockRejectedValueOnce(new Error('SR down too'));
    await expect(byStaff(s)).rejects.toThrow('The courier could not cancel this shipment');
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, status: 'AWB_ASSIGNED', cancelled: false, due: false });
  });

  it('refusing because it is cancelled already does not hold the refund up', async () => {
    const s = await booked();
    stop.mockRejectedValueOnce(new Error('Order is already cancelled'));
    lookUp.mockResolvedValueOnce({ order_id: '1', shipment_id: '1', status: 'CANCELED' });
    await byStaff(s);
    expect(await state(s)).toEqual(SETTLED);
  });

  it('refusing a cancellation the sweep picked up is told to the store desk', async () => {
    const s = await booked();
    ledgerDown();
    await expect(byStaff(s)).rejects.toThrow('ledger down');
    stop.mockRejectedValueOnce(new Error('SR down'));
    expect(await orders.resumeSettlements(LATER())).toBe(0);
    expect(alertStaff).toHaveBeenCalledWith(expect.objectContaining({ desk: 'STORE', title: `Order not cancelled: ${s.order.order_no}` }));
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false });
  });

  it.each([
    ['PET_STORE', 'CANCELLED', 'STORE'],
    ['POD_SHOP', 'RTO_DELIVERED', 'FINANCE'],
  ])('ending a %s order as %s tells the %s desk its buyer is owed', async (channel, status, desk) => {
    const s = await seed({ channel, fulfilment_status: 'SHIPPED' });
    if (channel === 'PET_STORE') {
      await productOrderService.advanceStatus(s.id, status as FulfilmentStatus);
    } else {
      await ProductOrderModel.updateOne({ _id: s.id }, { $set: { pod_id: null } });
      await productOrderService.advanceStatus(s.id, status as FulfilmentStatus);
    }
    expect(alertStaff).toHaveBeenCalledWith(expect.objectContaining({ desk, title: `Order needs a refund: ${s.order.order_no}` }));
  });
});

describe('a parcel brought back to the warehouse', () => {
  const back = () => seed({ fulfilment_status: 'RTO_DELIVERED' });
  const report = async (s: Seeded) => afterStoreStatusChange((await ProductOrderModel.findById(s.id))!, 'RTO');

  it('refunds the buyer once when the webhook and a tracking pull both report it', async () => {
    const s = await back();
    await Promise.all([report(s), report(s)]);
    expect(await state(s)).toEqual({ ...SETTLED, status: 'RTO_DELIVERED' });
    expect((await ProductOrderModel.findById(s.id))!.cancelled_by).toBe('COURIER_RTO');
  });

  it('is settled by the sweep when the report was cut off', async () => {
    const s = await back();
    ledgerDown();
    await report(s);
    expect(await state(s)).toMatchObject({ ...UNTOUCHED, cancelled: false });
    expect(await orders.resumeSettlements(LATER())).toBe(1);
    expect(await state(s)).toMatchObject({ refunded: 850, stock: 7, coins: 100 });
  });
});

describe('cash on delivery', () => {
  const cod = { gateway: 'COD', status: 'PENDING', coins_redeemed: 0 };
  const onTheWay = { payment_method: 'COD', fulfilment_status: 'DELIVERED', coins_share: 0, cod_amount: 1000 };
  async function pair(first: Record<string, unknown> = {}, second: Record<string, unknown> = {}) {
    const a = await seed({ ...onTheWay, ...first }, cod);
    const b = await seed({ ...onTheWay, payment_id: a.payment._id, pickup_location_id: 'WH-2', ...second }, cod);
    return { a, b };
  }
  const paid = async (s: Seeded) => (await PaymentModel.findById(s.payment._id))!.status;

  it('is paid once both parcels of one payment are collected at the same moment', async () => {
    const { a, b } = await pair();
    await Promise.all([orders.markCodCollected(a.id), orders.markCodCollected(b.id)]);
    expect(await paid(a)).toBe('SUCCESS');
  });

  it('is paid when one parcel is collected and the other called off afterwards', async () => {
    const { a, b } = await pair({}, { fulfilment_status: 'AWAITING_SHIPMENT' });
    await orders.markCodCollected(a.id);
    expect(await paid(a)).toBe('PENDING');
    await byStaff(b);
    expect(await paid(a)).toBe('SUCCESS');
  });

  it('is off when every parcel is called off', async () => {
    const open = { fulfilment_status: 'AWAITING_SHIPMENT' };
    const { a, b } = await pair(open, open);
    await byStaff(a);
    expect(await paid(a)).toBe('PENDING');
    await byStaff(b);
    expect(await paid(a)).toBe('FAILED');
    expect((await PaymentModel.findById(a.payment._id))!.metadata.cod_cancelled_at).toEqual(expect.any(String));
  });

  it('is marked collected by the sweep when the delivery report was cut off', async () => {
    const s = await seed(onTheWay, cod);
    expect(await orders.resumeSettlements(LATER())).toBe(1);
    expect(await paid(s)).toBe('SUCCESS');
    // Marked once: a second press leaves the first time standing.
    const at = (await ProductOrderModel.findById(s.id))!.cod_collected_at;
    await afterStoreStatusChange(s.order, 'SHIPPED');
    expect((await ProductOrderModel.findById(s.id))!.cod_collected_at).toEqual(at);
  });
});

describe('a return', () => {
  const delivered = () => seed({ fulfilment_status: 'DELIVERED', delivered_at: new Date(), tracking_events: [{ status: 'DELIVERED', at: new Date() }] });
  const file = (s: Seeded, amount: number, over: Record<string, unknown> = {}) =>
    StoreReturnModel.create({
      return_no: `RET-M${++seq}`,
      order_id: s.order._id,
      order_no: s.order.order_no,
      payment_id: s.payment._id,
      buyer_id: s.order.buyer_id,
      items: [{ product_id: s.product._id, name: 'Leash', qty: 1, unit_cost: 500 }],
      reason: 'Broken',
      status: 'RECEIVED',
      refund_amount: amount,
      ...over,
    });
  const refund = (ret: { _id: unknown }, over = {}) => returns.update(staff, String(ret._id), { status: 'REFUNDED', ...over });

  it('is refunded once however many people press it', async () => {
    const s = await delivered();
    const ret = await file(s, 400);
    expect(won(await Promise.allSettled([refund(ret), refund(ret), refund(ret)]))).toBe(1);
    expect((await state(s)).refunded).toBe(400);
  });

  it('refuses a step on a return that somebody has just moved', async () => {
    const s = await delivered();
    const ret = await file(s, 400, { status: 'REQUESTED' });
    const move = StoreReturnModel.findOneAndUpdate.bind(StoreReturnModel);
    const moved = jest.spyOn(StoreReturnModel, 'findOneAndUpdate').mockImplementationOnce(((...args: Parameters<typeof move>) => {
      moved.mockRestore();
      return StoreReturnModel.updateOne({ _id: ret._id }, { $set: { status: 'REJECTED' } }).then(() => move(...args));
    }) as never);
    // Staff read it waiting; a colleague turned it down before this approval was saved.
    await expect(returns.update(staff, String(ret._id), { status: 'APPROVED' })).rejects.toThrow('cannot move to approved');
    expect((await StoreReturnModel.findById(ret._id))?.status).toBe('REJECTED');
  });

  it('gives back no more than the order took when two of its returns are refunded at once', async () => {
    const s = await delivered();
    const [a, b] = [await file(s, 500), await file(s, 500)];
    expect(won(await Promise.allSettled([refund(a), refund(b)]))).toBe(1);
    expect((await state(s)).refunded).toBe(500);
  });

  it('still counts a refunded return after it is closed, at what was really given back', async () => {
    const s = await delivered();
    const [a, b] = [await file(s, 800), await file(s, 800)];
    await refund(a);
    const closed = await returns.update(staff, String(a._id), { status: 'CLOSED', refund_amount: 1, refund_mode: 'COINS' });
    expect(closed).toMatchObject({ status: 'CLOSED', refund_amount: 800, refund_mode: 'ORIGINAL' });
    await expect(refund(b)).rejects.toThrow('This order has ₹150.00 left to refund');
    expect((await state(s)).refunded).toBe(800);
  });

  it('stays received when the coins cannot be given back', async () => {
    const s = await delivered();
    const ret = await file(s, 400);
    ledgerDown();
    await expect(refund(ret, { refund_mode: 'COINS' })).rejects.toThrow('ledger down');
    expect((await StoreReturnModel.findById(ret._id))!).toMatchObject({ status: 'RECEIVED', refunded_at: null, refund_mode: 'ORIGINAL' });
    await refund(ret, { refund_mode: 'COINS' });
    expect((await state(s)).coins).toBe(400);
  });

  it('goes back on the shelf once, on receipt or by the restock button', async () => {
    const s = await delivered();
    const ret = await file(s, 400, { status: 'APPROVED' });
    await Promise.allSettled([1, 2].map(() => returns.update(staff, String(ret._id), { status: 'RECEIVED', restock: true })));
    expect(await state(s)).toMatchObject({ stock: 6, sold: 1 });
    await shipping.restockReturn(String(ret._id));
    expect((await state(s)).stock).toBe(6);

    const other = await file(s, 400);
    await Promise.all([shipping.restockReturn(String(other._id)), shipping.restockReturn(String(other._id))]);
    expect((await state(s)).stock).toBe(7);
  });

  it('cannot take the same units twice, asked for at once or twice in one request', async () => {
    const s = await delivered();
    const line = { product_id: String(s.product._id), variant_id: '' };
    const ask = (items: { product_id: string; variant_id: string; qty: number }[]) =>
      returns.request(ctxOf(s), { order_no: s.order.order_no, items, reason: 'Broken' });
    await expect(ask([{ ...line, qty: 2 }, { ...line, qty: 1 }])).rejects.toThrow('Only 0 of Leash can still be returned');
    expect(won(await Promise.allSettled([ask([{ ...line, qty: 2 }]), ask([{ ...line, qty: 2 }])]))).toBe(1);
    expect(await StoreReturnModel.countDocuments({ order_id: s.order._id })).toBe(1);
  });
});
