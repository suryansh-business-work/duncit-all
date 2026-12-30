import { Types, type ClientSession } from 'mongoose';
import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import {
  ProductOrderModel,
  type FulfilmentStatus,
  type IOrderCancelDue,
  type IOrderRefund,
  type IProductOrder,
} from '@modules/commerce/productOrder/productOrder.model';
import { productOrderService } from '@modules/commerce/productOrder/productOrder.service';
import { IN_FLIGHT_MS } from '@modules/commerce/productOrder/productOrder.refund';
import { alertStaff } from '@services/notify/staffAlert';
import { cancelOrders, findOrderByChannelId } from '@modules/commerce/shiprocket/shiprocket.gateway';
import { mapShiprocketStatus, nextStatus } from '@modules/commerce/shiprocket/shiprocket.statusMap';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { creditCoinsBack, recordPaymentRefund } from '@modules/finance/payment/payment.refundRecord';
import { StoreProductModel } from './storeProduct.model';
import { UserModel } from '@modules/access/user/user.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { getStoreSettings } from './storeSettings.model';
import { shipmentView } from '@modules/commerce/shiprocket/shiprocket.shipment';
import { StoreReturnModel } from './storeReturn.model';
import { mailOrderUpdate } from './store.emails';
import { whatsappOrderUpdate } from './store.whatsapp';
import { CANCELLABLE, storeOrderCash, toStoreOrder } from './store.order.mapper';
import { badInput, forbidden, notFound, sameSecret, toObjectId } from './store.shared';

/**
 * A pet-store order after checkout: the buyer's view of it (their orders, a
 * guest's lookup, cancelling), the ecomm portal's operations on it, and the
 * one reaction to a status change — COD settling on delivery and the buyer
 * being told.
 */

export type StoreRefundMode = 'ORIGINAL' | 'COINS';

const PET_STORE = { channel: 'PET_STORE' } as const;

/** Units already on an open or settled return, per `product|variant`. */
async function returnedQtyFor(orderId: Types.ObjectId) {
  const returns = await StoreReturnModel.find({ order_id: orderId, status: { $ne: 'REJECTED' } })
    .select('items')
    .lean();
  const map = new Map<string, number>();
  for (const r of returns) {
    for (const i of r.items) {
      const key = `${String(i.product_id)}|${i.variant_id ?? ''}`;
      map.set(key, (map.get(key) ?? 0) + i.qty);
    }
  }
  return map;
}

/** The buyer's view of one order, with its returns folded in. */
async function buyerView(order: IProductOrder) {
  const [payment, settings, returned] = await Promise.all([
    PaymentModel.findById(order.payment_id),
    getStoreSettings(),
    returnedQtyFor(order._id as Types.ObjectId),
  ]);
  return toStoreOrder(order, payment, {
    returnsEnabled: settings.returns_enabled,
    returnWindowDays: settings.return_window_days,
    returnedQty: returned,
  });
}

/** Load an order its buyer may act on: their own account's, or a guest's by key. */
async function ownedOrder(ctx: GraphQLContext, orderNo: string, accessKey?: string | null) {
  const order = await ProductOrderModel.findOne({ ...PET_STORE, order_no: String(orderNo ?? '').trim() }).select(
    '+access_key'
  );
  if (!order) notFound('Order not found');
  if (order.buyer_id) {
    if (ctx.user?.id && String(order.buyer_id) === String(ctx.user.id)) return order;
    forbidden('Sign in with the account that placed this order');
  }
  if (accessKey && sameSecret(accessKey, order.access_key)) return order;
  forbidden('This order link is not valid');
}

/* ------------------------------------------------------------------ *
 * Money going back
 * ------------------------------------------------------------------ */

// The ledger writes are shared with the pod shop and live in finance;
// re-exported for the store's own modules.
export { creditCoinsBack, recordPaymentRefund };

/** Put cancelled / returned units back on the shelf and off the sold count. */
export async function restock(
  items: { product_id: unknown; variant_id?: string; qty: number }[],
  session?: ClientSession
) {
  for (const item of items) {
    const qty = Math.floor(Number(item.qty) || 0);
    const productId = toObjectId(item.product_id);
    if (!productId || qty <= 0) continue;
    const inc: Record<string, number> = { inventory_count: qty, 'store.sold_count': -qty };
    const options: Record<string, unknown> = { session };
    if (item.variant_id && Types.ObjectId.isValid(item.variant_id)) {
      inc['variants.$[v].inventory_count'] = qty;
      options.arrayFilters = [{ 'v._id': new Types.ObjectId(item.variant_id) }];
    }
    await StoreProductModel.updateOne({ _id: productId }, { $inc: inc }, options);
  }
  const ids = items.map((item) => toObjectId(item.product_id)).filter(Boolean);
  await StoreProductModel.updateMany(
    { _id: { $in: ids }, 'store.sold_count': { $lt: 0 } },
    { $set: { 'store.sold_count': 0 } },
    { session }
  );
}

interface CancelOptions {
  by: 'CUSTOMER' | 'ADMIN';
  byName: string;
  reason: string;
  refundMode: StoreRefundMode;
}

/** ShipRocket refuses to cancel a shipment twice: one it says is cancelled already has been stopped. */
async function stopCourier(order: IProductOrder) {
  // One the courier itself cancelled has nothing left to stop.
  if (!order.shiprocket?.order_id || order.fulfilment_status === 'CANCELLED') return;
  try {
    await cancelOrders([order.shiprocket.order_id]);
  } catch (error) {
    const found = await findOrderByChannelId(order.order_no).catch(() => null);
    if (mapShiprocketStatus(found?.status) !== 'CANCELLED') throw error;
  }
}

/** Give a claimed order back untouched: the courier would still deliver it. */
async function releaseClaim(order: IProductOrder, due: IOrderCancelDue) {
  await ProductOrderModel.updateOne(
    { _id: order._id, 'cancel_due.at': due.at },
    { $set: { cancelled_at: null, cancel_reason: '', cancelled_by: '', cancel_due: null } }
  );
}

/** The cancellation, its stock and its money, written together. Null when it was settled already. */
async function settleCancel(order: IProductOrder, due: IOrderCancelDue) {
  const { restock_on_cancel: restocks } = await getStoreSettings();
  const event = { status: 'CANCELLED', code: 0, location: '', note: order.cancel_reason, at: new Date() };
  return withTransaction(async (session) => {
    const settled = await ProductOrderModel.findOneAndUpdate(
      { _id: order._id, 'cancel_due.at': due.at },
      { $set: { fulfilment_status: 'CANCELLED', cancel_due: null }, $push: { tracking_events: event } },
      { new: true, session }
    );
    if (!settled) return null;
    if (restocks) await restock(settled.line_items, session);
    await settleCancellationMoney(settled, due, session);
    return settled;
  });
}

/**
 * Everything a claimed cancellation still owes: the courier first (a parcel
 * already booked must be cancelled with ShipRocket or it ships anyway), then the
 * order, the stock and the money in one write, then the news. The claim leaves
 * `cancel_due` on the order until that write clears it, so one cut off half way
 * is finished by the store's sweep.
 */
async function finishCancel(order: IProductOrder, due: IOrderCancelDue): Promise<IProductOrder> {
  try {
    await stopCourier(order);
  } catch (error) {
    logs.server.error('store', 'cancelOrder', { error, order_no: order.order_no });
    await releaseClaim(order, due);
    badInput('The courier could not cancel this shipment — please contact support');
  }
  const settled = await settleCancel(order, due);
  if (!settled) return order;
  await mailOrderUpdate(settled);
  await whatsappOrderUpdate(settled);
  return settled;
}

/** Call an order off. Of two presses at once only one gets past the claim. Answers the cancelled order. */
async function cancelOrder(order: IProductOrder, opts: CancelOptions): Promise<IProductOrder> {
  // Cancelled by the courier alone: nobody has given the buyer anything back yet.
  const byCourier = opts.by === 'ADMIN' && order.fulfilment_status === 'CANCELLED';
  if (order.cancelled_at || (order.fulfilment_status === 'CANCELLED' && !byCourier)) {
    badInput('This order is already cancelled');
  }
  if (!byCourier && !CANCELLABLE.has(order.fulfilment_status)) {
    badInput('This order can no longer be cancelled — it is already with the courier');
  }
  const at = new Date();
  const due: IOrderCancelDue = {
    at,
    initiated_by: opts.by === 'ADMIN' ? 'STORE_ADMIN_CANCEL' : 'STORE_CUSTOMER_CANCEL',
    refund_mode: opts.refundMode,
  };
  const claimed = await ProductOrderModel.findOneAndUpdate(
    { _id: order._id, cancelled_at: null, fulfilment_status: order.fulfilment_status },
    {
      $set: {
        cancelled_at: at,
        cancel_reason: opts.reason.trim().slice(0, 500) || 'Cancelled',
        cancelled_by: opts.by === 'ADMIN' ? `ADMIN:${opts.byName}` : 'CUSTOMER',
        cancel_due: due,
      },
    },
    { new: true }
  );
  if (!claimed) badInput('This order has just changed. Reload and try again.');
  return finishCancel(claimed, due);
}

/**
 * Write down what a cancellation gave back, on the order it was for — where the
 * pod shop has always kept it. A RECORD only: nothing reads it to move money.
 * Finance › Ecomm › Order Refunds lists it; without it that page has to work the
 * figures out again and cannot tell a cash refund from one taken as coins.
 *
 * RECORDED is the pod shop's own word for "nothing was sent to a gateway" —
 * true of every pet-store refund, which Finance pays out from the refund log.
 */
async function recordRefundFacts(
  order: IProductOrder,
  facts: { cash: number; coins: number; initiatedBy: string },
  session?: ClientSession
) {
  const refund: IOrderRefund = {
    status: 'RECORDED',
    amount: facts.cash,
    coins: facts.coins,
    razorpay_refund_id: '',
    attempted_at: null,
    refunded_at: new Date(),
    error: '',
    initiated_by: facts.initiatedBy,
    finance_recorded: facts.cash > 0,
  };
  await ProductOrderModel.updateOne({ _id: order._id }, { $set: { refund } }, { session });
  order.refund = refund;
}

/** The money and coins of one called-off order. Runs inside the write that calls it off. */
async function settleCancellationMoney(
  order: IProductOrder,
  due: Pick<IOrderCancelDue, 'initiated_by' | 'refund_mode'>,
  session?: ClientSession
) {
  const payment = await PaymentModel.findById(order.payment_id).session(session ?? null);
  if (!payment) return;
  const initiatedBy = due.initiated_by;
  const reason = `Order ${order.order_no} cancelled`;
  // A guest has no wallet: `creditCoinsBack` credits nothing, so none is recorded.
  const coinsBack = payment.user_id ? Math.max(0, Math.floor(order.coins_share ?? 0)) : 0;
  await creditCoinsBack(payment, order.coins_share, `store-cancel:${String(order._id)}`, reason, session);
  if (order.payment_method === 'COD') {
    // Nothing was paid. Only the coins that were spent on it come back.
    await recordRefundFacts(order, { cash: 0, coins: coinsBack, initiatedBy }, session);
    await closeCodPayment(order.payment_id, session);
    return;
  }
  const cash = storeOrderCash(order);
  if (due.refund_mode === 'COINS' && payment.user_id) {
    await creditCoinsBack(payment, Math.floor(cash), `store-cancel-cash:${String(order._id)}`, reason, session);
    await recordRefundFacts(order, { cash: 0, coins: coinsBack + Math.floor(cash), initiatedBy }, session);
    return;
  }
  await recordPaymentRefund(payment, cash, reason, initiatedBy, null, session);
  await recordRefundFacts(order, { cash, coins: coinsBack, initiatedBy }, session);
}

/* ------------------------------------------------------------------ *
 * Reacting to a status change (courier webhook, tracking pull, operator)
 * ------------------------------------------------------------------ */

/**
 * The one reaction to a pet-store order moving. Called by every path that
 * writes a fulfilment status, AFTER it is saved: a COD parcel delivered is
 * cash collected, and the buyer is told about the moves they care about.
 */
export async function afterStoreStatusChange(order: IProductOrder, previous: FulfilmentStatus) {
  if (order.channel !== 'PET_STORE' || order.fulfilment_status === previous) return;
  try {
    if (order.fulfilment_status === 'DELIVERED' && order.payment_method === 'COD' && !order.cod_collected_at) {
      await markCodCollected(order);
    }
    if (order.fulfilment_status === 'RTO_DELIVERED' && !order.cancelled_at) await settleReturnToOrigin(order);
    await mailOrderUpdate(order);
    await whatsappOrderUpdate(order);
  } catch (error) {
    logs.server.error('store', 'afterStoreStatusChange', { error, order_no: order.order_no });
  }
}

const RTO_REASON = 'Returned to origin — the courier could not deliver it';

/**
 * The parcel came back to the warehouse undelivered: the goods go back on the
 * shelf and the order is settled like a cancellation — a prepaid buyer is
 * refunded to the original payment, a COD order (never paid) is closed out.
 * One write, and only while nobody has settled the order yet: the courier's
 * webhook and a tracking pull can both report the same arrival.
 */
async function settleReturnToOrigin(order: IProductOrder) {
  const cancelled = { cancelled_at: new Date(), cancel_reason: RTO_REASON, cancelled_by: 'COURIER_RTO' };
  const settled = await withTransaction(async (session) => {
    const claimed = await ProductOrderModel.findOneAndUpdate(
      { _id: order._id, cancelled_at: null, fulfilment_status: 'RTO_DELIVERED' },
      { $set: cancelled },
      { new: true, session }
    );
    if (!claimed) return null;
    await restock(claimed.line_items, session);
    await settleCancellationMoney(claimed, { initiated_by: 'STORE_ADMIN_CANCEL', refund_mode: 'ORIGINAL' }, session);
    return claimed;
  });
  if (settled) Object.assign(order, cancelled, { refund: settled.refund });
}

/**
 * Where a Cash-on-Delivery payment stands once one of its orders is collected
 * or called off: paid when every order still wanted is collected, off when none
 * is wanted any more. The count it bumps makes two orders closing at the same
 * moment meet on the payment, so the later one sees them both.
 */
async function closeCodPayment(paymentId: unknown, session?: ClientSession) {
  await PaymentModel.updateOne({ _id: paymentId }, { $inc: { 'metadata.cod_orders_closed': 1 } }, { session });
  const orders = await ProductOrderModel.find({ payment_id: paymentId })
    .select('cancelled_at cod_collected_at')
    .session(session ?? null)
    .lean();
  const wanted = orders.filter((o) => !o.cancelled_at);
  if (wanted.some((o) => !o.cod_collected_at)) return;
  await PaymentModel.updateOne(
    { _id: paymentId, status: 'PENDING' },
    {
      $set:
        wanted.length > 0
          ? { status: 'SUCCESS', paid_at: new Date() }
          : { status: 'FAILED', 'metadata.cod_cancelled_at': new Date().toISOString() },
    },
    { session }
  );
}

/** Cash in hand for a COD order, once; the payment is captured once every order on it is. */
async function markCodCollected(order: IProductOrder) {
  const at = new Date();
  const collected = await withTransaction(async (session) => {
    const marked = await ProductOrderModel.updateOne(
      { _id: order._id, cod_collected_at: null },
      { $set: { cod_collected_at: at } },
      { session }
    );
    if (marked.modifiedCount > 0) await closeCodPayment(order.payment_id, session);
    return marked.modifiedCount > 0;
  });
  if (collected) order.cod_collected_at = at;
}

/* ------------------------------------------------------------------ *
 * The ecomm portal's order table
 * ------------------------------------------------------------------ */

const STORE_ORDER_TABLE: TableEntityConfig = {
  searchFields: ['order_no', 'buyer_name', 'buyer_email', 'buyer_phone', 'shiprocket.awb'],
  sortFields: {
    order_no: 'order_no',
    buyer_name: 'buyer_name',
    buyer_email: 'buyer_email',
    fulfilment_status: 'fulfilment_status',
    payment_method: 'payment_method',
    total: 'total',
    cod_amount: 'cod_amount',
    created_at: 'created_at',
    updated_at: 'updated_at',
    awb: 'shiprocket.awb',
  },
  filterFields: {
    order_no: { type: 'string' },
    buyer_name: { type: 'string' },
    buyer_email: { type: 'string' },
    fulfilment_status: { type: 'enum' },
    payment_method: { type: 'enum' },
    awb: { path: 'shiprocket.awb', type: 'string' },
    total: { type: 'number' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1, _id: -1 },
};

async function adminOrder(id: string) {
  const oid = toObjectId(id);
  const order = oid ? await ProductOrderModel.findOne({ _id: oid, ...PET_STORE }) : null;
  if (!order) notFound('Order not found');
  return order;
}

/** Run one leftover; its failure is logged and never holds up the others. */
async function attempt(operation: string, order: IProductOrder, work: () => Promise<unknown>): Promise<number> {
  try {
    await work();
    return 1;
  } catch (error) {
    logs.server.error('store', operation, { error, order_no: order.order_no });
    return 0;
  }
}

/** Nobody is waiting on this answer any more, so a courier's refusal is told to the store's own desk. */
async function finishOrTell(order: IProductOrder) {
  try {
    await finishCancel(order, order.cancel_due as IOrderCancelDue);
  } catch (error) {
    await alertStaff({
      desk: 'STORE',
      title: `Order not cancelled: ${order.order_no}`,
      lines: [(error as Error).message, 'Cancel it again from the order in the E-Commerce console.'],
    });
    throw error;
  }
}

export const storeOrderService = {
  /**
   * Settle what a crash or a restart cut off half way: a cancellation claimed
   * and never finished, a parcel back at the warehouse whose buyer was not
   * refunded, a delivered COD order not marked collected. Each still says so on
   * its own row, and is left alone until it is too old to be in progress.
   */
  async resumeSettlements(now = Date.now()): Promise<number> {
    const before = { $lt: new Date(now - IN_FLIGHT_MS) };
    const left = (filter: Record<string, unknown>) => ProductOrderModel.find({ ...PET_STORE, ...filter }).limit(100);
    let done = 0;
    for (const order of await left({ 'cancel_due.at': before })) {
      done += await attempt('resumeCancel', order, () => finishOrTell(order));
    }
    for (const order of await left({ fulfilment_status: 'RTO_DELIVERED', cancelled_at: null, updated_at: before })) {
      done += await attempt('resumeReturnToOrigin', order, () => settleReturnToOrigin(order));
    }
    const uncollected = { fulfilment_status: 'DELIVERED', payment_method: 'COD', cod_collected_at: null, cancelled_at: null };
    for (const order of await left({ ...uncollected, updated_at: before })) {
      done += await attempt('resumeCodCollected', order, () => markCodCollected(order));
    }
    return done;
  },

  /** The signed-in buyer's pet-store orders, newest first. */
  async mine(ctx: GraphQLContext) {
    const user = requireAuth(ctx);
    const orders = await ProductOrderModel.find({ ...PET_STORE, buyer_id: new Types.ObjectId(user.id) })
      .sort({ created_at: -1, _id: -1 })
      .limit(100);
    return Promise.all(orders.map(buyerView));
  },

  async detail(ctx: GraphQLContext, orderNo: string, accessKey?: string | null) {
    return buyerView(await ownedOrder(ctx, orderNo, accessKey));
  },

  /** A guest's "where is my order": the order number plus the email or phone it was placed with. */
  async track(orderNo: string, contact: string) {
    const order = await ProductOrderModel.findOne({ ...PET_STORE, order_no: String(orderNo ?? '').trim() });
    const given = String(contact ?? '').trim().toLowerCase();
    const digits = given.replaceAll(/\D/g, '');
    const matches =
      !!order &&
      !!given &&
      (order.buyer_email.toLowerCase() === given ||
        (digits.length >= 10 && String(order.buyer_phone ?? '').replaceAll(/\D/g, '').endsWith(digits.slice(-10))));
    if (!matches) notFound('We could not find an order with those details');
    return buyerView(order);
  },

  async cancelMine(ctx: GraphQLContext, orderNo: string, reason: string, accessKey?: string | null) {
    const order = await ownedOrder(ctx, orderNo, accessKey);
    return buyerView(
      await cancelOrder(order, { by: 'CUSTOMER', byName: order.buyer_name, reason, refundMode: 'ORIGINAL' })
    );
  },

  table(query?: TableQueryInput | null) {
    return runTableQuery<IProductOrder>(ProductOrderModel, { ...PET_STORE }, query, STORE_ORDER_TABLE).then(
      ({ docs, total, page, page_size }) => ({ rows: docs.map(productOrderService.toPub), total, page, page_size })
    );
  },

  async adminDetail(id: string) {
    const order = await adminOrder(id);
    const [payment, returns, orderCount] = await Promise.all([
      PaymentModel.findById(order.payment_id),
      StoreReturnModel.find({ order_id: order._id }).sort({ created_at: -1 }).lean(),
      ProductOrderModel.countDocuments({ ...PET_STORE, buyer_email: order.buyer_email }),
    ]);
    const meta = (payment?.metadata ?? {}) as Record<string, any>;
    return {
      order: productOrderService.toPub(order),
      payment: payment
        ? {
            id: String(payment._id),
            payment_id: payment.payment_id,
            invoice_no: payment.invoice_no ?? '',
            status: payment.status,
            gateway: payment.gateway,
            total: payment.total,
            coupon_code: payment.coupon_code ?? '',
            coupon_discount: payment.coupon_discount ?? 0,
            coins_redeemed: payment.coins_redeemed ?? 0,
            combo_discount: Number(meta.store?.combo_discount) || 0,
            prepaid_discount: Number(meta.store?.prepaid_discount) || 0,
            cod_fee: Number(meta.store?.cod_fee) || 0,
            refunded_amount: Number(meta.refunded_amount) || 0,
            paid_at: payment.paid_at?.toISOString() ?? null,
          }
        : null,
      return_ids: returns.map((r) => String(r._id)),
      customer_order_count: orderCount,
      is_guest: !order.buyer_id,
      shipment: shipmentView(order),
    };
  },

  async updateStatus(id: string, status: FulfilmentStatus, note: string) {
    const order = await adminOrder(id);
    if (status === 'CANCELLED') badInput('Use Cancel order — it also handles the stock and the refund');
    // The order only moves forward, by the same lifecycle tracking follows: a
    // delivered order cannot go back to pending, and a final state stays final.
    if (!nextStatus(order.fulfilment_status, status)) {
      badInput(`An order that is ${order.fulfilment_status} cannot be moved to ${status}`);
    }
    return productOrderService.advanceStatus(String(order._id), status, note);
  },

  async addNote(ctx: GraphQLContext, id: string, text: string) {
    const clean = String(text ?? '').trim();
    if (!clean) badInput('Write the note first');
    const user = requireAuth(ctx);
    const author = await UserModel.findById(user.id).select('profile.first_name profile.last_name auth.email').lean();
    const name =
      `${author?.profile?.first_name ?? ''} ${author?.profile?.last_name ?? ''}`.trim() || author?.auth?.email || '';
    const order = await adminOrder(id);
    order.notes.push({ text: clean.slice(0, 2000), by_id: user.id, by_name: name, at: new Date() } as any);
    await order.save();
    return productOrderService.toPub(order);
  },

  async adminCancel(ctx: GraphQLContext, id: string, reason: string, refundMode: StoreRefundMode) {
    const user = requireAuth(ctx);
    const order = await adminOrder(id);
    return productOrderService.toPub(
      await cancelOrder(order, { by: 'ADMIN', byName: user.email ?? user.id, reason, refundMode })
    );
  },

  async markCodCollected(id: string) {
    const order = await adminOrder(id);
    if (order.payment_method !== 'COD') badInput('This order was paid online');
    if (!order.cod_collected_at) await markCodCollected(order);
    return productOrderService.toPub(order);
  },

  async createShipment(id: string) {
    const order = await adminOrder(id);
    return productOrderService.createShipmentForOrder(String(order._id));
  },

  async refreshTracking(id: string) {
    const order = await adminOrder(id);
    return productOrderService.refreshTrackingById(String(order._id));
  },

  /** A customer's order history, for the portal's customer page. */
  async forCustomer(email: string) {
    const orders = await ProductOrderModel.find({ ...PET_STORE, buyer_email: String(email ?? '').toLowerCase() })
      .sort({ created_at: -1 })
      .limit(200);
    return orders.map(productOrderService.toPub);
  },
};
