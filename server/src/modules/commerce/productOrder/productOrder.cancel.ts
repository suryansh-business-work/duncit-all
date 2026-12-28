import { Types, type ClientSession } from 'mongoose';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import {
  ProductOrderModel,
  type FulfilmentStatus,
  type IOrderCancelDue,
  type IProductOrder,
} from './productOrder.model';
import { claimRefund, retryRefund, sendRefund } from './productOrder.refund';
import { notifyOrderCancelled } from './productOrder.notify';

/**
 * Calling off a POD-SHOP order: the Products portal's force cancel, and a
 * partner's "cancel and refund" deletion request once approved. The pet store
 * has its own (store.order.service) — different shop, different rules (rule 65).
 *
 * Order of steps: claim the order (so two operators cannot both cancel it),
 * stop the courier, then — in one transaction — mark it cancelled, put the stock
 * back and start the refund, then send the refund and say sorry. The claim
 * leaves `cancel_due` on the order until that transaction clears it, so one cut
 * off half way is finished by the sweep (productOrder.refundSweep).
 */

/** States an order is finished in — nothing left to cancel or wait for. */
export const CLOSED_STATUSES: FulfilmentStatus[] = ['DELIVERED', 'PICKED_UP', 'CANCELLED', 'RTO_DELIVERED'];

/** Before the courier has the parcel: a refused courier cancel here means the parcel would still ship. Mirrors `BRAND_CANCELLABLE` in `@duncit/utils`. */
const BEFORE_PICKUP = new Set<FulfilmentStatus>([
  'PENDING',
  'AWAITING_SHIPMENT',
  'AWB_ASSIGNED',
  'PICKUP_SCHEDULED',
  'READY_FOR_PICKUP',
  'FAILED',
]);

/** A pod-shop order still running — the filter deletion checks and the warning count by. */
export const openPodShopOrderFilter = (extra: Record<string, unknown> = {}) => ({
  channel: 'POD_SHOP',
  cancelled_at: null,
  fulfilment_status: { $nin: CLOSED_STATUSES },
  ...extra,
});

/** The buyer holds the goods: nothing left to call off. Any other uncancelled order still owes its buyer the money — one the courier cancelled or brought back included. */
const HANDED_OVER: FulfilmentStatus[] = ['DELIVERED', 'PICKED_UP'];
/** The courier itself says the parcel is stopped: there is nothing left to ask it. */
const COURIER_DONE = new Set<FulfilmentStatus>(['CANCELLED', 'RTO_DELIVERED']);

/** Who cancelled: the Products/Finance team, a deletion request, the brand that sold it, or a guest giving up a booking on a moved pod. */
export type CancelSource = 'ADMIN' | 'DELETION' | 'BRAND' | 'GUEST';

export interface CancelInput {
  source: CancelSource;
  /** Who pressed it (email or id) — written on the order and in the logs. */
  actor: string;
  reason: string;
  /** The deletion request this cancel belongs to — kept on the order, so its refund can be listed under the request. */
  deletionRequest?: { id: Types.ObjectId; no: string };
}

function bad(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_REQUEST' } });
}

const INITIATED_BY: Record<CancelSource, string> = {
  ADMIN: 'POD_SHOP_ADMIN_CANCEL',
  DELETION: 'POD_SHOP_DELETION_CANCEL',
  BRAND: 'POD_SHOP_BRAND_CANCEL',
  GUEST: 'POD_SHOP_GUEST_CANCEL',
};

/** ShipRocket refuses to cancel a shipment twice: one it says is cancelled already has been stopped. */
async function courierStopped(order: IProductOrder): Promise<boolean> {
  const { findOrderByChannelId } = await import('@modules/commerce/shiprocket/shiprocket.gateway');
  const { mapShiprocketStatus } = await import('@modules/commerce/shiprocket/shiprocket.statusMap');
  const found = await findOrderByChannelId(order.order_no);
  return mapShiprocketStatus(found?.status) === 'CANCELLED';
}

/** Stop the courier. Answers a warning when the parcel is already moving and cannot be stopped. */
async function stopCourier(order: IProductOrder, status: FulfilmentStatus): Promise<string> {
  if (!order.shiprocket?.order_id || COURIER_DONE.has(status)) return '';
  const { withShiprocketAccount } = await import('@modules/commerce/shiprocket/shiprocket.client');
  const { accountForOrder } = await import('@modules/commerce/shiprocket/shiprocket.shipment');
  const { cancelOrders } = await import('@modules/commerce/shiprocket/shiprocket.gateway');
  try {
    const account = await accountForOrder(order);
    await withShiprocketAccount(account, async () => {
      try {
        await cancelOrders([order.shiprocket.order_id]);
      } catch (error) {
        if (!(await courierStopped(order).catch(() => false))) throw error;
      }
    });
    return '';
  } catch (error) {
    logs.server.error('productOrder', 'stopCourier', { error, order_no: order.order_no });
    if (BEFORE_PICKUP.has(status)) throw error;
    return `ShipRocket could not stop shipment ${order.shiprocket.awb || order.shiprocket.order_id} (already ${status}) — arrange a return to origin with the courier.`;
  }
}

/** Put the units back on the product (and its variant) and off the pod's sold count. */
async function restockPodShop(order: IProductOrder, session?: ClientSession) {
  for (const item of order.line_items) {
    const qty = Math.floor(Number(item.qty) || 0);
    if (qty <= 0) continue;
    const inc: Record<string, number> = { inventory_count: qty };
    const options: Record<string, unknown> = { session };
    if (item.variant_id && Types.ObjectId.isValid(item.variant_id)) {
      inc['variants.$[v].inventory_count'] = qty;
      options.arrayFilters = [{ 'v._id': new Types.ObjectId(item.variant_id) }];
    }
    await InventoryProductModel.updateOne({ _id: item.product_id }, { $inc: inc }, options);
    if (order.pod_id) {
      await PodModel.updateOne(
        { _id: order.pod_id, product_requests: { $elemMatch: { product_id: item.product_id, sold_count: { $gte: qty } } } },
        { $inc: { 'product_requests.$.sold_count': -qty } },
        { session }
      );
    }
  }
}

export const refundRequestFor = (order: IProductOrder, reason: string, initiatedBy: string) => ({
  paymentId: order.payment_id,
  gross: order.total,
  receipt: order.order_no,
  reason,
  initiatedBy,
});

/** A cancelled order's refund: all of it, for the reason and by the desk that cancelled it. */
export const cancelRefundRequest = (order: IProductOrder, initiatedBy: string) =>
  refundRequestFor(order, `Order ${order.order_no} cancelled: ${order.cancel_reason}`, initiatedBy);

/** Give a claimed order back untouched: the courier would still deliver it. */
async function releaseClaim(order: IProductOrder, due: IOrderCancelDue) {
  await ProductOrderModel.updateOne(
    { _id: order._id, 'cancel_due.at': due.at },
    {
      $set: {
        cancelled_at: null,
        cancel_reason: '',
        cancelled_by: '',
        cancel_due: null,
        deletion_request_id: null,
        deletion_request_no: '',
      },
    }
  );
}

/** The cancellation, its stock and its refund, written together. Null when it was settled already. */
function settleCancel(order: IProductOrder, due: IOrderCancelDue, warning: string) {
  const at = new Date();
  const note = { text: warning, by_id: '', by_name: 'System', at };
  return withTransaction(async (session) => {
    const settled = await ProductOrderModel.findOneAndUpdate(
      { _id: order._id, 'cancel_due.at': due.at },
      {
        $set: { fulfilment_status: 'CANCELLED', cancel_due: null },
        $push: {
          tracking_events: { status: 'CANCELLED', code: 0, location: '', note: order.cancel_reason, at },
          ...(warning ? { notes: note } : {}),
        },
      },
      { new: true, session }
    );
    if (!settled) return null;
    await restockPodShop(settled, session);
    await claimRefund(settled, cancelRefundRequest(settled, due.initiated_by), ProductOrderModel, session);
    return settled;
  });
}

/** Everything a claimed cancellation still owes, from the courier to the buyer's message. */
export async function finishCancel(order: IProductOrder, due: IOrderCancelDue): Promise<IProductOrder> {
  const status = order.fulfilment_status;
  let warning = '';
  try {
    warning = await stopCourier(order, status);
  } catch (error) {
    await releaseClaim(order, due);
    bad(`The courier could not cancel this shipment, so the order was left as it is: ${(error as Error).message}`);
  }
  const doc = await settleCancel(order, due, warning);
  if (!doc) return order;
  await sendRefund(doc, cancelRefundRequest(doc, due.initiated_by), ProductOrderModel);
  await notifyOrderCancelled(doc);
  logs.server.info('productOrder', 'cancel', {
    order_no: doc.order_no,
    cancelled_by: doc.cancelled_by,
    previous_status: status,
    refund_status: doc.refund.status,
    courier_warning: warning || undefined,
  });
  return doc;
}

/** Cancel one pod-shop order with a full refund. Answers the cancelled order. */
export async function cancelPodShopOrder(orderId: string, input: CancelInput): Promise<IProductOrder> {
  const reason = String(input.reason ?? '').trim().slice(0, 500);
  if (!reason) bad('Give the reason — the buyer is told it');
  if (!Types.ObjectId.isValid(orderId)) bad('Order not found');
  const current = await ProductOrderModel.findById(orderId);
  if (!current) throw new GraphQLError('Order not found', { extensions: { code: 'NOT_FOUND' } });
  if (current.channel !== 'POD_SHOP') bad('Pet-store orders are cancelled from the E-Commerce portal');
  const status = current.fulfilment_status;
  // The brand may stop an order only while the parcel is still with it. Once the
  // courier has it, stopping it is a courier matter the Products team handles.
  if (input.source === 'BRAND' && !BEFORE_PICKUP.has(status) && !CLOSED_STATUSES.includes(status)) {
    bad('The courier already has this parcel, so it can no longer be cancelled from here. Ask Duncit support to stop it, or let the buyer return it once it arrives.');
  }
  const now = new Date();
  const due: IOrderCancelDue = { at: now, initiated_by: INITIATED_BY[input.source], refund_mode: 'ORIGINAL' };
  const claim: Record<string, unknown> = {
    cancelled_at: now,
    cancel_reason: reason,
    cancelled_by: `${input.source}:${input.actor}`,
    cancel_due: due,
  };
  if (input.deletionRequest) {
    claim.deletion_request_id = input.deletionRequest.id;
    claim.deletion_request_no = input.deletionRequest.no;
  }

  // The claim: only one caller gets past this for an open order.
  const order = await ProductOrderModel.findOneAndUpdate(
    { _id: current._id, channel: 'POD_SHOP', cancelled_at: null, fulfilment_status: { $nin: HANDED_OVER } },
    { $set: claim },
    { new: true }
  );
  if (!order) bad('This order is already delivered or cancelled');
  return finishCancel(order, due);
}

/** Retry the refund of a cancelled order that Razorpay refused. */
export async function retryOrderRefund(orderId: string) {
  const order = Types.ObjectId.isValid(orderId) ? await ProductOrderModel.findById(orderId) : null;
  if (!order) throw new GraphQLError('Order not found', { extensions: { code: 'NOT_FOUND' } });
  if (!order.cancelled_at) bad('Only a cancelled order has a refund to retry');
  const by = order.refund.initiated_by || INITIATED_BY.ADMIN;
  await retryRefund(order, cancelRefundRequest(order, by), ProductOrderModel);
  return order;
}
