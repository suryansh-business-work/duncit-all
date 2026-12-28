/**
 * When a backed-out guest's refund must be paid, and the one reminder Finance
 * gets before that day.
 *
 * The refund itself stays a Finance action: a booking paid partly in coins is
 * refunded part by part, and nothing here moves money. The due date is set as
 * the spot is refilled, from the refund window guests are quoted.
 */
import { startClusterJob } from '@utils/clusterJob';
import { announceBackoutRefundReminder } from '@modules/finance/finance/finance.slack';
import { getFinanceSettings, refundProcessingDaysOf } from '@modules/finance/finance/finance.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { BackoutRequestModel, type IBackoutRequest } from './backoutRequest.model';

const DAY_MS = 24 * 60 * 60_000;
/** How long before the due date Finance is reminded. */
const REMIND_BEFORE_MS = 2 * DAY_MS;
const SWEEP_INTERVAL_MS = 60 * 60_000;
const FIRST_SWEEP_DELAY_MS = 3 * 60_000;

/** The day a refund owed since `owedFrom` must be paid by. */
export async function backoutRefundDueAt(owedFrom: Date): Promise<Date> {
  return new Date(owedFrom.getTime() + refundProcessingDaysOf(await getFinanceSettings()) * DAY_MS);
}

/** Still owed: refilled, paid for, and not refunded in full. */
const OWED = { status: 'SPOT_FILLED', payment_id: { $ne: null }, refund_processed_at: null };

const filledAt = (request: IBackoutRequest): Date =>
  request.events.find((event) => event.status === 'SPOT_FILLED')?.at ?? request.updated_at;

/** Requests refilled before due dates were kept get theirs, counted from the refill. */
async function dateOlderRequests(): Promise<void> {
  const undated = await BackoutRequestModel.find({ ...OWED, refund_due_at: null });
  for (const request of undated) {
    await BackoutRequestModel.updateOne(
      { _id: request._id, refund_due_at: null },
      { $set: { refund_due_at: await backoutRefundDueAt(filledAt(request)) } }
    );
  }
}

/** Tell Finance once about each refund falling due soon (or already late). Returns how many. */
export async function runBackoutRefundReminders(): Promise<number> {
  await dateOlderRequests();
  const due = await BackoutRequestModel.find({
    ...OWED,
    refund_due_at: { $lte: new Date(Date.now() + REMIND_BEFORE_MS) },
    refund_due_alerted_at: null,
  }).sort({ refund_due_at: 1 });
  let reminded = 0;
  for (const request of due) {
    // A payment refunded in full since (the pod was cancelled) settled this one too.
    if (!(await PaymentModel.exists({ _id: request.payment_id, status: 'SUCCESS' }))) continue;
    // Claimed first, still owed at that moment: one reminder, never a second.
    const claimed = await BackoutRequestModel.findOneAndUpdate(
      { _id: request._id, ...OWED, refund_due_alerted_at: null },
      { $set: { refund_due_alerted_at: new Date() } }
    );
    if (!claimed) continue;
    const pod = await PodModel.findById(claimed.pod_id).setOptions({ includeDeleted: true }).select('pod_title').lean();
    announceBackoutRefundReminder(claimed, pod?.pod_title);
    reminded += 1;
  }
  return reminded;
}

/** Start the reminder loop. Returns a stop function. No-ops under NODE_ENV=test. */
export function startBackoutRefundReminders(): () => void {
  return startClusterJob({
    component: 'backout-refund-due',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: runBackoutRefundReminders,
  });
}
