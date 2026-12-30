import type { ClientSession } from 'mongoose';
import { PaymentModel, type IPayment } from './payment.model';
import { coinService } from '@modules/finance/coin/coin.service';

/**
 * The two ledger writes every order-level refund makes, whichever shop sold
 * the order (pet store or pod shop). Kept in finance so neither shop imports
 * the other to give money back; both land in Finance › User Refund Logs alike.
 */

/**
 * A payment update that adds `amount` to its running refunded total and writes
 * `stamps` beside it. The database does the adding, so two refunds of one
 * payment both count: each used to read the total, add its own part and write
 * the sum back, and the slower one erased the other.
 */
export function addRefunded(amount: number, stamps: Record<string, unknown>) {
  const soFar = { $convert: { input: '$metadata.refunded_amount', to: 'double', onError: 0, onNull: 0 } };
  // An update pipeline reads a string starting with "$" as a field name, and a refund's reason is free text.
  const literal = Object.entries(stamps).map(([path, value]) => [path, { $literal: value }] as const);
  return {
    $set: {
      ...Object.fromEntries(literal),
      'metadata.refunded_amount': { $round: [{ $add: [soFar, amount] }, 2] },
    },
  };
}

/** The payment's list of Razorpay refund ids with this one on it, once. */
const withRefundId = (refundId: string) => {
  const ids = { $ifNull: ['$metadata.razorpay_refund_ids', []] };
  return { $cond: [{ $in: [refundId, ids] }, ids, { $concatArrays: [ids, [refundId]] }] };
};

/**
 * Record a refund on the payment it reverses — the same stamps every other
 * refund flow writes, so it lands in Finance › User Refund Logs for payout.
 * `razorpayRefundId` is the `rfnd_…` id when the money went back through
 * Razorpay, kept so the log shows (and searches by) the id the dashboard shows.
 */
export async function recordPaymentRefund(
  payment: IPayment,
  amount: number,
  reason: string,
  initiatedBy: string,
  razorpayRefundId?: string | null,
  session?: ClientSession
) {
  if (amount <= 0) return;
  const refundId = razorpayRefundId?.trim();
  const whole = { $gte: ['$metadata.refunded_amount', { $subtract: ['$total', 0.01] }] };
  await PaymentModel.updateOne(
    { _id: payment._id },
    [
      addRefunded(amount, {
        'metadata.refunded_at': new Date().toISOString(),
        'metadata.refund_reason': reason,
        'metadata.refund_initiated_by': initiatedBy,
      }),
      ...(refundId ? [{ $set: { 'metadata.razorpay_refund_ids': withRefundId(refundId) } }] : []),
      {
        $set: {
          status: { $cond: [whole, 'REFUNDED', '$status'] },
          // Nothing is owed any more — a captured-but-unbooked payment leaves the
          // reconciler's needs-refund count once its money is back.
          needs_refund: { $cond: [whole, false, '$needs_refund'] },
        },
      },
    ],
    { session }
  );
}

/** Coins back into a buyer's balance, once per key (the ledger dedupes). */
export async function creditCoinsBack(
  payment: IPayment,
  coins: number,
  key: string,
  reason: string,
  session?: ClientSession
) {
  if (!payment.user_id || coins <= 0) return 0;
  // refundForBackout is the ledger's generic idempotent PAYMENT_REFUND credit;
  // `backoutId` is only its dedupe key, here the order or return it refunds.
  return coinService.refundForBackout({
    userId: String(payment.user_id),
    backoutId: key,
    paymentId: payment.payment_id,
    coins,
    reason,
    session,
  });
}
