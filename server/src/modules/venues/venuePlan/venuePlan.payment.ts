import { findCapturedPaymentForOrder } from '@modules/finance/payment/razorpay.gateway';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { applyPurchase, markPurchasePaid } from './venuePlan.apply';
import { PLAN_LOG } from './venuePlan.constants';
import { VenuePlanPurchaseModel, type IVenuePlanPurchase } from './venuePlan.model';

/**
 * Asking Razorpay whether a plan was really paid for, and the sweep behind it.
 * The sweep catches an owner who closed the page after paying, and a payment
 * that was recorded but whose plan never started.
 */

const MINUTE_MS = 60_000;
const SWEEP_INTERVAL_MS = 5 * MINUTE_MS;
const FIRST_SWEEP_DELAY_MS = 3 * MINUTE_MS;
/** A checkout younger than this is probably still on screen. */
const GRACE_MS = 3 * MINUTE_MS;
/** Razorpay can capture late; a plan's payment is looked for this long. */
const WINDOW_MS = 5 * 24 * 60 * MINUTE_MS;
const BATCH = 25;

/** Start the plan if Razorpay holds captured money for exactly this bill. Otherwise the purchase stays as it was. */
export async function adoptCapture(purchase: IVenuePlanPurchase): Promise<IVenuePlanPurchase> {
  await VenuePlanPurchaseModel.updateOne({ _id: purchase._id }, { $set: { checked_at: new Date() } });
  const captured = await findCapturedPaymentForOrder(purchase.razorpay_order_id);
  if (!captured) return purchase;
  if (captured.amount !== purchase.total_paise) {
    logs.server.error(PLAN_LOG, 'amount', {
      purchaseId: purchase._id.toHexString(),
      capturedPaise: captured.amount,
      totalPaise: purchase.total_paise,
      msg: 'captured amount differs from the bill; left for a person',
    });
    return purchase;
  }
  return markPurchasePaid(purchase, captured.id);
}

async function eachSafely(purchases: IVenuePlanPurchase[], operation: string, run: (purchase: IVenuePlanPurchase) => Promise<unknown>) {
  await inSequence(purchases, async (purchase) => {
    try {
      await run(purchase);
    } catch (error) {
      logs.server.warn(PLAN_LOG, operation, { error, purchaseId: purchase._id.toHexString(), msg: 'sweep step failed' });
    }
  });
}

export async function sweepVenuePlans(now = Date.now()): Promise<void> {
  const waiting = await VenuePlanPurchaseModel.find({
    status: 'PENDING',
    method: 'RAZORPAY',
    created_at: { $gte: new Date(now - WINDOW_MS), $lte: new Date(now - GRACE_MS) },
  })
    .sort({ checked_at: 1 })
    .limit(BATCH);
  await eachSafely(waiting, 'sweepPayments', adoptCapture);

  const unapplied = await VenuePlanPurchaseModel.find({
    status: 'PAID',
    applied_at: null,
    paid_at: { $lte: new Date(now - MINUTE_MS) },
  }).limit(BATCH);
  await eachSafely(unapplied, 'sweepPlans', (purchase) => applyPurchase(purchase));
}

/** Start the plan sweep. No-ops under NODE_ENV=test. */
export function startVenuePlanSweep(): void {
  startClusterJob({
    component: PLAN_LOG,
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: sweepVenuePlans,
  });
}
