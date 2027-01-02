import { describe, expect, it } from 'vitest';
import {
  checkoutPaymentFacts,
  checkoutPaymentNotes,
  checkoutRefunds,
  deliveryEstimate,
  groupLinesByBrand,
  groupOrdersByCheckout,
  otherCheckoutOrders,
} from '../src';

const order = (id: string, payment_id?: string) => ({ id, payment_id });

describe('groupOrdersByCheckout', () => {
  it('puts the shipments of one payment together, keeping the list’s order', () => {
    const checkouts = groupOrdersByCheckout([order('a', 'p1'), order('b', 'p2'), order('c', 'p1'), order('d')]);
    expect(checkouts.map((c) => [c.key, c.paymentId, c.orders.map((o) => o.id)])).toEqual([
      ['p1', 'p1', ['a', 'c']],
      ['p2', 'p2', ['b']],
      ['d', '', ['d']],
    ]);
  });

  it('finds the other shipments of an order’s payment, and none without one', () => {
    const all = [order('a', 'p1'), order('b', 'p2'), order('c', 'p1'), order('d')];
    expect(otherCheckoutOrders(all, order('a', 'p1')).map((o) => o.id)).toEqual(['c']);
    expect(otherCheckoutOrders(all, order('d'))).toEqual([]);
  });
});

describe('groupLinesByBrand', () => {
  it('names each brand, Duncit’s own goods, and no one for an unknown seller', () => {
    const groups = groupLinesByBrand([
      { brand_id: 'b1', brand_name: 'Paw Co', sku: '1' },
      { brand_id: null, brand_name: '', sku: '2' },
      { brand_id: 'b1', brand_name: 'Paw Co', sku: '3' },
      { brand_id: 'b2', brand_name: '', sku: '4' },
    ]);
    expect(groups.map((g) => [g.key, g.seller, g.lines.map((l) => l.sku)])).toEqual([
      ['b1', { key: 'mweb.podShopOrders.soldBy', vars: { brand: 'Paw Co' } }, ['1', '3']],
      ['duncit', { key: 'mweb.podShopOrders.soldByDuncit' }, ['2']],
      ['b2', null, ['4']],
    ]);
  });

  it('claims no seller when the line carries no brand facts at all', () => {
    expect(groupLinesByBrand([{}])[0].seller).toBeNull();
  });
});

describe('deliveryEstimate', () => {
  const shipped = { fulfilment_method: 'SHIP', fulfilment_status: 'SHIPPED', shiprocket: { etd: 'Sep 23, 2026' } };

  it('is the courier’s own words while the parcel is on its way', () => {
    expect(deliveryEstimate(shipped)).toBe('Sep 23, 2026');
  });

  it.each([
    ['delivered', { delivered_at: '2026-09-22T00:00:00.000Z' }],
    ['cancelled', { cancelled_at: '2026-09-22T00:00:00.000Z' }],
    ['lost', { fulfilment_status: 'LOST' }],
    ['a pickup order', { fulfilment_method: 'PICKUP' }],
    ['without a shipment', { shiprocket: null }],
    ['without an estimate', { shiprocket: {} }],
  ])('is empty for an order that is %s', (_name, over) => {
    expect(deliveryEstimate({ ...shipped, ...over })).toBe('');
  });
});

const payment = {
  payment_id: 'DUN-1',
  razorpay_payment_id: 'pay_abc',
  gateway: 'razorpay',
  status: 'SUCCESS',
  target_type: 'PRODUCT',
  total: 900,
  coins_redeemed: 50,
  coupon_discount: 100,
  currency_symbol: '₹',
  paid_at: '2026-09-20T00:00:00.000Z',
};
const money = (amount: number) => `Rs${amount}`;
const date = (iso: string) => `on:${iso}`;

describe('checkoutPaymentFacts', () => {
  it('lists the amount, date, method, both references, coins and coupon', () => {
    expect(checkoutPaymentFacts(payment, money, date)).toEqual([
      { id: 'amount', labelKey: 'mweb.podShopOrders.amountPaid', value: 'Rs900' },
      { id: 'date', labelKey: 'mweb.podShopOrders.paidOn', value: 'on:2026-09-20T00:00:00.000Z' },
      { id: 'method', labelKey: 'mweb.orderDetail.paymentMethod', valueKey: 'mweb.podShopOrders.methodRazorpay' },
      { id: 'reference', labelKey: 'mweb.orderDetail.paymentRef', value: 'DUN-1' },
      { id: 'gateway-reference', labelKey: 'mweb.podShopOrders.razorpayId', value: 'pay_abc' },
      { id: 'coins', labelKey: 'mweb.orderDetail.coinsUsed', value: '50' },
      { id: 'coupon', labelKey: 'mweb.podShopOrders.couponDiscount', value: 'Rs100' },
    ]);
  });

  it('leaves out what was not recorded and shows an unknown gateway as stored', () => {
    const bare = { ...payment, razorpay_payment_id: null, paid_at: null, coins_redeemed: 0, coupon_discount: 0, gateway: 'NEWPAY' };
    const facts = checkoutPaymentFacts(bare, money, date);
    expect(facts.map((f) => f.id)).toEqual(['amount', 'method', 'reference']);
    expect(facts[1]).toEqual({ id: 'method', labelKey: 'mweb.orderDetail.paymentMethod', value: 'NEWPAY' });
  });

  it('says when the payment also covered a pod booking, or was refunded', () => {
    expect(checkoutPaymentNotes(payment)).toEqual([]);
    expect(checkoutPaymentNotes({ ...payment, target_type: 'POD', status: 'REFUNDED' })).toEqual([
      'mweb.podShopOrders.includesPodBooking',
      'mweb.podShopOrders.paymentRefunded',
    ]);
  });
});

describe('checkoutRefunds', () => {
  const refund = (status: string) => ({ status, amount: 10, coins: 0 });

  it('lists the recorded refunds of these orders and of their returns only', () => {
    const refunds = checkoutRefunds(
      [
        { id: 'o1', order_no: 'A', refund: refund('PROCESSED') },
        { id: 'o2', order_no: 'B', refund: refund('NONE') },
      ],
      [
        { id: 'r1', order_id: 'o2', return_no: 'RET-1', refund: refund('PENDING') },
        { id: 'r2', order_id: 'o2', return_no: 'RET-2', refund: refund('NONE') },
        { id: 'r3', order_id: 'other', return_no: 'RET-3', refund: refund('PENDING') },
      ],
    );
    expect(refunds.map((r) => [r.id, r.label])).toEqual([
      ['o1', { key: 'mweb.orderDetail.orderNo', vars: { orderNo: 'A' } }],
      ['r1', { key: 'mweb.podShopOrders.returnNo', vars: { returnNo: 'RET-1' } }],
    ]);
  });
});
