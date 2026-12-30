import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { alertStaff } from '@services/notify/staffAlert';
import { PodShopReturnModel } from '@modules/commerce/podShopReturn/podShopReturn.model';
import { returnRefundRequest } from '@modules/commerce/podShopReturn/podShopReturn.service';
import { ProductOrderModel, type IOrderCancelDue, type IProductOrder } from './productOrder.model';
import { cancelRefundRequest, finishCancel } from './productOrder.cancel';
import { IN_FLIGHT_MS, retryRefund } from './productOrder.refund';

/**
 * Finishing the pod-shop money a crash or a restart cut off half way. Three
 * things can be left behind, and each still says so on its own row:
 *
 *  - a cancellation claimed but not settled (`cancel_due` still set) — its
 *    courier, stock and refund are done now;
 *  - an order's refund still PENDING — looked up at Razorpay by its receipt and
 *    sent only when it is not there;
 *  - a return's refund still PENDING — the same.
 *
 * All three wait out {@link IN_FLIGHT_MS}, so a request still working is never
 * overtaken. A refund Razorpay refuses goes to FAILED and Finance, not back here.
 */

const INTERVAL_MS = 5 * 60_000;
const FIRST_RUN_DELAY_MS = 90_000;
const BATCH = 50;

/** Run one leftover; its failure is logged and never holds up the others. */
async function attempt(operation: string, ref: string, work: () => Promise<unknown>): Promise<number> {
  try {
    await work();
    return 1;
  } catch (error) {
    logs.server.error('productOrder', operation, { error, ref });
    return 0;
  }
}

/** Nobody is waiting on this answer any more, so a courier's refusal is told to the desk that would have read it. */
async function finishOrTell(order: IProductOrder) {
  try {
    await finishCancel(order, order.cancel_due as IOrderCancelDue);
  } catch (error) {
    await alertStaff({
      desk: 'FINANCE',
      title: `Order not cancelled: ${order.order_no}`,
      lines: [(error as Error).message, 'Cancel it again from the order in the Products console.'],
    });
    throw error;
  }
}

/** One pass. Answers how many leftovers were finished. */
export async function resumePodShopRefunds(now = Date.now()): Promise<number> {
  const before = { $lt: new Date(now - IN_FLIGHT_MS) };
  let done = 0;
  const halfCancelled = await ProductOrderModel.find({ channel: 'POD_SHOP', 'cancel_due.at': before }).limit(BATCH);
  for (const order of halfCancelled) {
    done += await attempt('resumeCancel', order.order_no, () => finishOrTell(order));
  }
  const unsent = { 'refund.status': 'PENDING', 'refund.attempted_at': before };
  for (const order of await ProductOrderModel.find({ channel: 'POD_SHOP', ...unsent }).limit(BATCH)) {
    done += await attempt('resumeRefund', order.order_no, () =>
      retryRefund(order, cancelRefundRequest(order, order.refund.initiated_by), ProductOrderModel)
    );
  }
  for (const ret of await PodShopReturnModel.find(unsent).limit(BATCH)) {
    done += await attempt('resumeRefund', ret.return_no, () => retryRefund(ret, returnRefundRequest(ret), PodShopReturnModel));
  }
  if (done > 0) logs.server.info('productOrder', 'resumeRefunds', { done });
  return done;
}

/** Start the sweep, on the scheduler leader. No-ops under NODE_ENV=test. */
export function startPodShopRefundScheduler(): () => void {
  return startClusterJob({
    component: 'pod-shop-refunds',
    operation: 'sweep',
    firstDelayMs: FIRST_RUN_DELAY_MS,
    intervalMs: INTERVAL_MS,
    run: resumePodShopRefunds,
  });
}
