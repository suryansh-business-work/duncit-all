import crypto from 'node:crypto';
import { Types, type ClientSession } from 'mongoose';
import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { withTransaction } from '@utils/mongoTransaction';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PaymentModel, type IPayment } from '@modules/finance/payment/payment.model';
import { StoreProductModel } from './storeProduct.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { getStoreSettings } from './storeSettings.model';
import {
  StoreReturnModel,
  STORE_RETURN_STATUSES,
  type IStoreReturn,
  type StoreRefundMode,
  type StoreReturnStatus,
} from './storeReturn.model';
import { bookReturnPickup } from '@modules/commerce/shiprocket/shiprocket.returns';
import { mailReturnUpdate } from './store.emails';
import { returnDeadline, storeOrderCash } from './store.order.mapper';
import { creditCoinsBack, recordPaymentRefund, restock } from './store.order.service';
import { listingOf } from './store.product';
import { badInput, forbidden, iso, notFound, round2, sameSecret, toObjectId } from './store.shared';

/**
 * Sending pet-store goods back. The buyer raises a request against a delivered
 * order inside its return window; the ecomm portal approves or rejects it,
 * arranges the pickup, receives the goods (optionally back into stock) and
 * refunds — to the original payment through Finance, or instantly as coins.
 */

/** The moves an operator may make from each status. */
const NEXT: Record<StoreReturnStatus, StoreReturnStatus[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['PICKUP_SCHEDULED', 'RECEIVED', 'REJECTED'],
  PICKUP_SCHEDULED: ['RECEIVED', 'REJECTED'],
  RECEIVED: ['REFUNDED', 'CLOSED'],
  REFUNDED: ['CLOSED'],
  REJECTED: ['CLOSED'],
  CLOSED: [],
};

const newReturnNo = () => `RET-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

export const toReturnPub = (r: IStoreReturn) => ({
  id: String(r._id),
  return_no: r.return_no,
  order_id: String(r.order_id),
  order_no: r.order_no,
  buyer_name: r.buyer_name,
  buyer_email: r.buyer_email,
  is_guest: !r.buyer_id,
  items: r.items.map((i) => ({
    product_id: String(i.product_id),
    variant_id: i.variant_id,
    name: i.name,
    variant_label: i.variant_label,
    image_url: i.image_url,
    qty: i.qty,
    unit_price: i.unit_cost,
  })),
  reason: r.reason,
  comments: r.comments,
  images: r.images,
  status: r.status,
  next_statuses: NEXT[r.status],
  refund_amount: r.refund_amount,
  refund_mode: r.refund_mode,
  refunded_at: iso(r.refunded_at),
  restocked: r.restocked,
  admin_note: r.admin_note,
  events: r.events.map((e) => ({ status: e.status, note: e.note, by: e.by, at: e.at.toISOString() })),
  pickup: {
    sr_order_id: r.pickup.sr_order_id,
    awb: r.pickup.awb,
    courier_name: r.pickup.courier_name,
    status: r.pickup.status,
    tracking_status: r.pickup.tracking_status,
    last_error: r.pickup.last_error,
    last_synced_at: iso(r.pickup.last_synced_at),
    events: r.pickup.events.map((e) => ({
      status: e.status,
      location: e.location,
      note: e.note,
      at: e.at.toISOString(),
    })),
  },
  created_at: r.created_at.toISOString(),
  updated_at: r.updated_at.toISOString(),
});

const RETURN_TABLE: TableEntityConfig = {
  searchFields: ['return_no', 'order_no', 'buyer_name', 'buyer_email'],
  sortFields: {
    return_no: 'return_no',
    order_no: 'order_no',
    buyer_name: 'buyer_name',
    status: 'status',
    refund_amount: 'refund_amount',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    status: { type: 'enum' },
    refund_mode: { type: 'enum' },
    buyer_email: { type: 'string' },
    order_no: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1, _id: -1 },
};

export interface ReturnRequestInput {
  order_no: string;
  access_key?: string | null;
  items: { product_id: string; variant_id?: string | null; qty: number }[];
  reason: string;
  comments?: string | null;
  images?: string[] | null;
}

async function eligibleOrder(ctx: GraphQLContext, orderNo: string, accessKey?: string | null) {
  const order = await ProductOrderModel.findOne({ channel: 'PET_STORE', order_no: orderNo.trim() }).select(
    '+access_key'
  );
  if (!order) notFound('Order not found');
  const owns = order.buyer_id
    ? ctx.user?.id && String(order.buyer_id) === String(ctx.user.id)
    : accessKey && sameSecret(accessKey, order.access_key);
  if (!owns) forbidden('This order is not yours to return');
  return order;
}

/** Returns of one order meet on this write: the later of two at once then counts what the first one took. */
const holdReturnsOf = (orderId: unknown, session?: ClientSession) =>
  ProductOrderModel.updateOne({ _id: orderId }, { $inc: { returns_rev: 1 } }, { session });

/** Units a return may still claim for each purchased line. */
async function claimable(orderId: Types.ObjectId, lines: any[], session?: ClientSession) {
  const open = await StoreReturnModel.find({ order_id: orderId, status: { $ne: 'REJECTED' } })
    .select('items')
    .session(session ?? null)
    .lean();
  const taken = new Map<string, number>();
  for (const r of open) {
    for (const i of r.items) {
      const key = `${String(i.product_id)}|${i.variant_id}`;
      taken.set(key, (taken.get(key) ?? 0) + i.qty);
    }
  }
  return new Map(
    lines.map((l) => {
      const key = `${String(l.product_id)}|${l.variant_id}`;
      return [key, { line: l, left: l.qty - (taken.get(key) ?? 0) }];
    })
  );
}

/** The lines a buyer asked to send back, each checked against what is left to return. */
function itemsToReturn(
  asked: ReturnRequestInput['items'],
  left: Awaited<ReturnType<typeof claimable>>,
  returnable: Map<string, boolean>
) {
  const items = asked
    .filter((i) => Number(i.qty) > 0)
    .map((i) => {
      const hit = left.get(`${i.product_id}|${i.variant_id ?? ''}`);
      if (!hit) badInput('An item is not part of this order');
      const qty = Math.floor(Number(i.qty));
      // Taken off as it is asked for: two entries for one line cannot slip past the limit together.
      hit.left -= qty;
      if (hit.left < 0) badInput(`Only ${hit.left + qty} of ${hit.line.name} can still be returned`);
      if (returnable.get(String(i.product_id)) === false) badInput(`${hit.line.name} cannot be returned`);
      return {
        product_id: hit.line.product_id,
        variant_id: hit.line.variant_id,
        name: hit.line.name,
        variant_label: hit.line.variant_label,
        image_url: hit.line.image_url,
        qty,
        unit_cost: hit.line.unit_cost,
      };
    });
  if (items.length === 0) badInput('Choose at least one item to return');
  return items;
}

export const storeReturnService = {
  async request(ctx: GraphQLContext, input: ReturnRequestInput) {
    const settings = await getStoreSettings();
    if (!settings.returns_enabled) badInput('Returns are not accepted right now');
    const order = await eligibleOrder(ctx, input.order_no, input.access_key);
    const deadline = returnDeadline(order, settings.return_window_days);
    if (!deadline) badInput('A return can be requested once the order is delivered');
    if (deadline.getTime() < Date.now()) badInput('The return window for this order has closed');
    const reason = input.reason.trim();
    if (!reason) badInput('Choose why you are returning it');
    const productIds = input.items.map((i) => toObjectId(i.product_id)).filter(Boolean);
    const products = await StoreProductModel.find({ _id: { $in: productIds } }).select('store').lean();
    const returnable = new Map(products.map((p) => [String(p._id), listingOf(p).returnable]));
    const doc = await withTransaction(async (session) => {
      await holdReturnsOf(order._id, session);
      const left = await claimable(order._id as Types.ObjectId, order.line_items, session);
      const items = itemsToReturn(input.items, left, returnable);
      const goods = round2(items.reduce((s, i) => s + i.unit_cost * i.qty, 0));
      // The buyer's share of the order's discount comes off the estimate.
      const discountShare = order.items_total > 0 ? (order.discount_total * goods) / order.items_total : 0;
      const [created] = await StoreReturnModel.create(
        [
          {
            return_no: newReturnNo(),
            order_id: order._id,
            order_no: order.order_no,
            payment_id: order.payment_id,
            buyer_id: order.buyer_id ?? null,
            buyer_name: order.buyer_name,
            buyer_email: order.buyer_email,
            items,
            reason: reason.slice(0, 200),
            comments: String(input.comments ?? '').trim().slice(0, 2000),
            images: (input.images ?? []).filter((u) => /^https?:\/\//.test(String(u))).slice(0, 6),
            status: 'REQUESTED',
            refund_amount: round2(Math.max(0, goods - discountShare)),
            events: [{ status: 'REQUESTED', note: reason, by: 'CUSTOMER', at: new Date() }],
          },
        ],
        { session }
      );
      return created;
    });
    // The buyer's record that we have it, with its reference — every later step
    // already mails, the request itself did not.
    await mailReturnUpdate(doc, order, `${order.currency_symbol ?? ''}${doc.refund_amount.toFixed(2)}`);
    return toReturnPub(doc);
  },

  async mine(ctx: GraphQLContext) {
    const user = requireAuth(ctx);
    const rows = await StoreReturnModel.find({ buyer_id: new Types.ObjectId(user.id) }).sort({ created_at: -1 }).limit(100);
    return rows.map(toReturnPub);
  },

  async forOrder(orderId: string) {
    const rows = await StoreReturnModel.find({ order_id: toObjectId(orderId) }).sort({ created_at: -1 });
    return rows.map(toReturnPub);
  },

  table(query?: TableQueryInput | null) {
    return runTableQuery<IStoreReturn>(StoreReturnModel, {}, query, RETURN_TABLE).then(
      ({ docs, total, page, page_size }) => ({ rows: docs.map(toReturnPub), total, page, page_size })
    );
  },

  async get(id: string) {
    const doc = await StoreReturnModel.findById(toObjectId(id));
    if (!doc) notFound('Return not found');
    return toReturnPub(doc);
  },

  /** Move a return along. REFUNDED records the money; RECEIVED may restock. One write: the step, the shelf and the money. */
  async update(ctx: GraphQLContext, id: string, input: ReturnUpdateInput) {
    const user = requireAuth(ctx);
    const doc = await withTransaction((session) => moveReturn(id, input, user.email ?? user.id, session));
    // Approval books the reverse pickup; a courier hiccup lands on pickup.last_error for a retry.
    if (input.status === 'APPROVED') await bookReturnPickup(doc);
    const order = await ProductOrderModel.findById(doc.order_id);
    const currency = order?.currency_symbol ?? '₹';
    await mailReturnUpdate(doc, order, `${currency}${doc.refund_amount.toFixed(2)}`);
    return toReturnPub(doc);
  },
};

export interface ReturnUpdateInput {
  status: StoreReturnStatus;
  note?: string | null;
  refund_amount?: number | null;
  refund_mode?: StoreRefundMode | null;
  restock?: boolean | null;
}

/**
 * One step of a return with everything it moves: the shelf, and the money. The
 * step is claimed from the status it was read in, so of two operators pressing
 * the same button only one refunds or restocks.
 */
async function moveReturn(id: string, input: ReturnUpdateInput, by: string, session?: ClientSession) {
  const doc = await StoreReturnModel.findById(toObjectId(id)).session(session ?? null);
  if (!doc) notFound('Return not found');
  if (!STORE_RETURN_STATUSES.includes(input.status)) badInput('Unknown return status');
  const from = doc.status;
  if (!NEXT[from].includes(input.status)) {
    badInput(`A ${from.toLowerCase()} return cannot move to ${input.status.toLowerCase()}`);
  }
  const note = String(input.note ?? '').trim().slice(0, 1000);
  const restocks = input.status === 'RECEIVED' && Boolean(input.restock) && !doc.restocked;
  const refunds = input.status === 'REFUNDED';
  const step: Partial<IStoreReturn> = { status: input.status };
  // Once refunded, what went back is a fact and no longer editable.
  if (input.refund_amount != null && !doc.refunded_at) step.refund_amount = round2(Math.max(0, Number(input.refund_amount) || 0));
  if (input.refund_mode && !doc.refunded_at) step.refund_mode = input.refund_mode;
  if (note) step.admin_note = note;
  if (restocks) step.restocked = true;
  if (refunds) step.refunded_at = new Date();
  // Checked before anything is written, so a refused refund leaves nothing behind.
  const payment = refunds ? await refundablePayment(doc, step, session) : null;
  const moved = await StoreReturnModel.findOneAndUpdate(
    { _id: doc._id, status: from },
    { $set: step, $push: { events: { status: input.status, note, by, at: new Date() } } },
    { new: true, session }
  );
  if (!moved) badInput('This return has just changed. Reload and try again.');
  if (restocks) await restock(moved.items, session);
  if (payment) await payReturn(moved, payment, session);
  return moved;
}

/**
 * The payment a return is refunded from, once the refund is allowed. A return
 * can give back no more than its order took. Every refund after delivery on a
 * pet-store order is a return (cancelling is before delivery), so the order's
 * other refunded returns — closed since or not — are everything already given
 * back:
 *
 *   • in all, at most the order's cash (storeOrderCash) plus the coins spent on it;
 *   • to the original payment, at most the cash not already refunded that way —
 *     coins spent come back as coins, never as money.
 */
async function refundablePayment(doc: IStoreReturn, step: Partial<IStoreReturn>, session?: ClientSession) {
  const payment = await PaymentModel.findById(doc.payment_id).session(session ?? null);
  if (!payment) badInput('The payment behind this order could not be found');
  const amount = round2(step.refund_amount ?? doc.refund_amount);
  const asCoins = (step.refund_mode ?? doc.refund_mode) === 'COINS';
  if (amount <= 0) badInput('Set the refund amount first');
  if (asCoins && !payment.user_id) badInput('A guest order can only be refunded to the original payment');
  await holdReturnsOf(doc.order_id, session);
  const order = await ProductOrderModel.findById(doc.order_id)
    .select('total discount_total round_off coins_share currency_symbol')
    .session(session ?? null)
    .lean();
  if (!order) badInput('The order behind this return could not be found');
  const others = await StoreReturnModel.find({ order_id: doc.order_id, _id: { $ne: doc._id }, refunded_at: { $ne: null } })
    .select('refund_amount refund_mode')
    .session(session ?? null)
    .lean();
  const refunded = (mode?: StoreRefundMode) =>
    others.filter((row) => !mode || row.refund_mode === mode).reduce((sum, row) => sum + (row.refund_amount || 0), 0);
  const cash = storeOrderCash(order);
  const currency = order.currency_symbol ?? '₹';
  const left = round2(cash + (order.coins_share ?? 0) - refunded());
  if (amount > left) badInput(`This order has ${currency}${Math.max(0, left).toFixed(2)} left to refund`);
  const cashLeft = round2(cash - refunded('ORIGINAL'));
  if (!asCoins && amount > cashLeft) {
    badInput(`Only ${currency}${Math.max(0, cashLeft).toFixed(2)} of this order was paid in money and is not yet refunded — refund the rest as coins`);
  }
  return payment;
}

async function payReturn(doc: IStoreReturn, payment: IPayment, session?: ClientSession) {
  const amount = round2(doc.refund_amount);
  const reason = `Return ${doc.return_no} on order ${doc.order_no}`;
  if (doc.refund_mode === 'COINS') {
    await creditCoinsBack(payment, Math.floor(amount), `store-return:${String(doc._id)}`, reason, session);
  } else {
    await recordPaymentRefund(payment, amount, reason, 'STORE_RETURN', null, session);
  }
}
