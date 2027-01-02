import type { ClientSession, Types } from 'mongoose';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import {
  OPEN_RETURN_STATUSES,
  PodShopReturnModel,
  type PodShopReturnStatus,
} from '@modules/commerce/podShopReturn/podShopReturn.model';
import {
  deliveredAt,
  returnableLines,
  type ReturnFacts,
  type ReturnOrderFacts,
} from '@modules/commerce/podShopReturn/podShopReturn.rules';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { appDate } from '@utils/app-time';
import { toPaise } from '@utils/money';
import { getFinanceSettings } from './finance.model';
import type { IPaymentRelease } from './paymentRelease.model';
import { computeSellerPayoutsForPod, sellerTotals } from './productInvoice.service';
import { sellerPayoutHeld } from './sellerPayoutHold.error';

/**
 * A product seller is paid for goods buyers have kept. Their ECOMM_PAYMENT
 * release waits until every returnable item it covers is past its return window
 * with no return open, and never pays for goods that were cancelled or returned.
 * Reads only.
 */

type HeldRelease = Pick<IPaymentRelease, 'pod_id' | 'host_user_id' | 'amount_requested'>;

type HeldOrder = ReturnOrderFacts & { _id: Types.ObjectId; order_no: string };

interface HeldReturn extends ReturnFacts {
  order_id: Types.ObjectId;
  return_no: string;
  status: PodShopReturnStatus;
}

const holdsAny = (lines: { product_id: unknown }[], mine: ReadonlySet<string>) =>
  lines.some((line) => mine.has(String(line.product_id)));

/** Why one order still holds the seller's money, or '' when nothing on it does. */
function windowHold(order: HeldOrder, mine: ReadonlySet<string>, returns: HeldReturn[], now: Date): string {
  const delivered = deliveredAt(order);
  const windows = returnableLines(order, returns, now);
  for (const [index, line] of order.line_items.entries()) {
    if (!mine.has(String(line.product_id)) || !line.return_window_days) continue;
    if (!delivered) {
      return `order ${order.order_no} has not been delivered or picked up yet, so its return window has not started. Mark it delivered or picked up, or cancel it.`;
    }
    if (windows[index].returnable_qty > 0) {
      return `the return window on order ${order.order_no} is open until ${appDate(windows[index].returnable_until)}.`;
    }
  }
  return '';
}

/** What the seller is owed today, and the commission on it, after every cancellation and refunded return. */
async function keptTotals(release: HeldRelease) {
  const pod = await PodModel.findById(release.pod_id)
    .select('product_requests')
    .setOptions({ includeDeleted: true })
    .orFail()
    .lean();
  const bySeller = await computeSellerPayoutsForPod(pod, await getFinanceSettings());
  const bucket = bySeller.get(String(release.host_user_id));
  return bucket ? sellerTotals(bucket) : { net_total: 0, commission_total: 0 };
}

/**
 * Throws the hold (see `isSellerPayoutHeld`) when `approvedAmount` of this seller release may not be paid now.
 * When goods went back, answers the commission on what was kept; otherwise nothing.
 */
export async function assertSellerPayoutDue(
  release: HeldRelease,
  approvedAmount: number,
  session?: ClientSession,
  now = new Date()
): Promise<number | undefined> {
  const orders = await ProductOrderModel.find({ pod_id: release.pod_id }, null, { session }).lean<HeldOrder[]>();
  const lineProducts = orders.flatMap((order) => order.line_items.map((line) => line.product_id));
  const products = await InventoryProductModel.find(
    { _id: { $in: lineProducts }, listing_submitted_by_id: String(release.host_user_id) },
    '_id',
    { session }
  ).lean();
  const mine = new Set(products.map((product) => String(product._id)));
  const returns = await PodShopReturnModel.find(
    { order_id: { $in: orders.map((order) => order._id) }, status: { $in: [...OPEN_RETURN_STATUSES, 'REFUNDED'] } },
    'order_id return_no status items',
    { session }
  ).lean<HeldReturn[]>();
  const myReturns = returns.filter((ret) => holdsAny(ret.items, mine));

  const open = myReturns.find((ret) => OPEN_RETURN_STATUSES.includes(ret.status));
  if (open) throw sellerPayoutHeld(`return ${open.return_no} is still open.`);

  for (const order of orders.filter((o) => !o.cancelled_at)) {
    const own = returns.filter((ret) => String(ret.order_id) === String(order._id));
    const reason = windowHold(order, mine, own, now);
    if (reason) throw sellerPayoutHeld(reason);
  }

  // Every return of the seller's left by now is a refunded one.
  const reversed = myReturns.length > 0 || orders.some((o) => o.cancelled_at && holdsAny(o.line_items, mine));
  if (!reversed) return undefined;
  const kept = await keptTotals(release);
  const payable = Math.min(release.amount_requested, kept.net_total);
  if (toPaise(approvedAmount) > toPaise(payable)) {
    throw sellerPayoutHeld(
      `some of these goods were cancelled or returned. Release at most ${payable.toFixed(2)} as a partial release, or reject the request when that is 0.`
    );
  }
  return kept.commission_total;
}
