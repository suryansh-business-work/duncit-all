/**
 * Pod Shop order history and detail, shared by mWeb and the native app
 * (rule 27): one checkout can buy from several brands and warehouses, so the
 * server records one order per shipment. These rules put a checkout back
 * together, split a shipment's lines by brand, and say what is known about its
 * delivery and payment — only what the server recorded. Framework-free: copy
 * comes back as literal bundle keys, dates stay ISO for each app to format.
 */
import { isTerminalFulfilment } from './product-orders';
import type { CopyLine, OrderRefundView } from './pod-shop-returns';

/** The orders one payment created, in the list's own order. */
export interface Checkout<T> {
  /** Stable list key: the payment, or the order itself when it names none. */
  key: string;
  paymentId: string;
  orders: T[];
}

export function groupOrdersByCheckout<T extends { id: string; payment_id?: string | null }>(
  orders: readonly T[],
): Checkout<T>[] {
  const byKey = new Map<string, Checkout<T>>();
  for (const order of orders) {
    const paymentId = order.payment_id ?? '';
    const key = paymentId || order.id;
    const checkout = byKey.get(key) ?? { key, paymentId, orders: [] };
    checkout.orders.push(order);
    byKey.set(key, checkout);
  }
  return [...byKey.values()];
}

/** The other shipments bought in the same payment as `order`. */
export function otherCheckoutOrders<T extends { id: string; payment_id?: string | null }>(
  orders: readonly T[],
  order: Readonly<{ id: string; payment_id?: string | null }>,
): T[] {
  if (!order.payment_id) return [];
  return orders.filter((other) => other.id !== order.id && other.payment_id === order.payment_id);
}

/** What an order line says about who sold it. */
export interface BrandedLine {
  brand_id?: string | null;
  brand_name?: string | null;
}

/** "Sold by …" — null when the line names no seller we can vouch for. */
function sellerCopy(line: BrandedLine): CopyLine | null {
  if (line.brand_name) return { key: 'mweb.podShopOrders.soldBy', vars: { brand: line.brand_name } };
  // A null brand is Duncit's own product; a brand id with no name is a brand no longer on record.
  return line.brand_id === null ? { key: 'mweb.podShopOrders.soldByDuncit' } : null;
}

export interface BrandGroup<T> {
  key: string;
  seller: CopyLine | null;
  lines: T[];
}

/** A shipment's lines under the brand that sold them, first brand first. */
export function groupLinesByBrand<T extends BrandedLine>(lines: readonly T[]): BrandGroup<T>[] {
  const byBrand = new Map<string, BrandGroup<T>>();
  for (const line of lines) {
    const key = line.brand_id ?? 'duncit';
    const group = byBrand.get(key) ?? { key, seller: sellerCopy(line), lines: [] };
    group.lines.push(line);
    byBrand.set(key, group);
  }
  return [...byBrand.values()];
}

/** The order facts the delivery line reads. */
export interface OrderForDelivery {
  fulfilment_method: string;
  fulfilment_status: string;
  cancelled_at?: string | null;
  delivered_at?: string | null;
  shiprocket?: Readonly<{ etd?: string | null }> | null;
}

/**
 * The courier's estimate for a shipment still on its way, in the courier's own
 * words — '' once it is delivered, cancelled or otherwise at rest, for a pickup
 * order, and when the courier gave none.
 */
export function deliveryEstimate(order: Readonly<OrderForDelivery>): string {
  const settled =
    !!order.delivered_at || !!order.cancelled_at || isTerminalFulfilment(order.fulfilment_status);
  if (settled || order.fulfilment_method !== 'SHIP') return '';
  return order.shiprocket?.etd ?? '';
}

const METHOD_KEYS: Readonly<Record<string, string>> = {
  RAZORPAY: 'mweb.podShopOrders.methodRazorpay',
  COINS: 'mweb.podShopOrders.methodCoins',
  COUPON: 'mweb.podShopOrders.methodCoupon',
  CASH: 'mweb.podShopOrders.methodCash',
  COD: 'mweb.orderDetail.paymentCod',
  DUMMY: 'mweb.podShopOrders.methodTest',
};

/** The buyer's own payment record, as `myPayments` / `myPayment` answer it. */
export interface CheckoutPaymentView {
  payment_id: string;
  razorpay_payment_id?: string | null;
  gateway: string;
  status: string;
  target_type: string;
  total: number;
  coins_redeemed: number;
  coupon_discount: number;
  currency_symbol: string;
  invoice_no?: string | null;
  paid_at?: string | null;
}

/** One label/value row of a checkout's payment. A `valueKey` is copy; a `value` is data. */
export interface PaymentFact {
  id: string;
  labelKey: string;
  value?: string;
  valueKey?: string;
}

/** What was paid, how and under which reference — a row only for what the payment records. */
export function checkoutPaymentFacts(
  payment: Readonly<CheckoutPaymentView>,
  money: (amount: number) => string,
  date: (iso: string) => string,
): PaymentFact[] {
  const methodKey = METHOD_KEYS[payment.gateway.toUpperCase()];
  const facts: (PaymentFact | false)[] = [
    { id: 'amount', labelKey: 'mweb.podShopOrders.amountPaid', value: money(payment.total) },
    !!payment.paid_at && { id: 'date', labelKey: 'mweb.podShopOrders.paidOn', value: date(payment.paid_at) },
    {
      id: 'method',
      labelKey: 'mweb.orderDetail.paymentMethod',
      ...(methodKey ? { valueKey: methodKey } : { value: payment.gateway }),
    },
    { id: 'reference', labelKey: 'mweb.orderDetail.paymentRef', value: payment.payment_id },
    !!payment.razorpay_payment_id && {
      id: 'gateway-reference',
      labelKey: 'mweb.podShopOrders.razorpayId',
      value: payment.razorpay_payment_id,
    },
    payment.coins_redeemed > 0 && {
      id: 'coins',
      labelKey: 'mweb.orderDetail.coinsUsed',
      value: String(payment.coins_redeemed),
    },
    payment.coupon_discount > 0 && {
      id: 'coupon',
      labelKey: 'mweb.podShopOrders.couponDiscount',
      value: money(payment.coupon_discount),
    },
  ];
  return facts.filter((fact): fact is PaymentFact => fact !== false);
}

/** What the amount above needs said with it — it is the whole payment's, not one order's. */
export function checkoutPaymentNotes(payment: Readonly<CheckoutPaymentView>): string[] {
  const notes: string[] = [];
  if (payment.target_type === 'POD') notes.push('mweb.podShopOrders.includesPodBooking');
  if (payment.status === 'REFUNDED') notes.push('mweb.podShopOrders.paymentRefunded');
  return notes;
}

/** One refund the server recorded against an order or one of its returns. */
export interface CheckoutRefund<R> {
  id: string;
  /** Names the order it was for, or the return. */
  label: CopyLine;
  refund: R;
}

export function checkoutRefunds<R extends OrderRefundView>(
  orders: readonly Readonly<{ id: string; order_no: string; refund: R }>[],
  returns: readonly Readonly<{ id: string; order_id: string; return_no: string; refund: R }>[],
): CheckoutRefund<R>[] {
  const ids = new Set(orders.map((order) => order.id));
  const cancelled = orders.map((order) => ({
    id: order.id,
    label: { key: 'mweb.orderDetail.orderNo', vars: { orderNo: order.order_no } },
    refund: order.refund,
  }));
  const returned = returns
    .filter((ret) => ids.has(ret.order_id))
    .map((ret) => ({
      id: ret.id,
      label: { key: 'mweb.podShopOrders.returnNo', vars: { returnNo: ret.return_no } },
      refund: ret.refund,
    }));
  return [...cancelled, ...returned].filter((entry) => entry.refund.status !== 'NONE');
}
