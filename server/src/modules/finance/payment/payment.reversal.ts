/**
 * A Finance refund gives the buyer their money back; it cannot take back what
 * the pod already paid its venue, host or club admin. This names those payouts
 * before the refund and keeps one linked record of it after.
 */
import { logs } from '@observability/log';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import type { IPayment } from './payment.model';
import { PaymentReversalModel, type IReversalPayout } from './payment.reversal.model';

/** The payouts Finance has already released for this payment's pod, oldest first. */
export async function releasedPayoutsFor(podId: IPayment['pod_id'] | string | null | undefined): Promise<IReversalPayout[]> {
  if (!podId) return [];
  const releases = await PaymentReleaseModel.find({ pod_id: podId, status: 'APPROVED' })
    .select('release_id kind approved_amount amount_requested reviewed_at')
    .sort({ reviewed_at: 1 })
    .lean();
  return releases.map((release) => ({
    release_id: release.release_id,
    kind: release.kind,
    amount: release.approved_amount ?? release.amount_requested,
    released_at: release.reviewed_at ?? null,
  }));
}

/**
 * Record the reversal of a refunded payment, once however often it is asked.
 * The money is on its way back by now, so a record that cannot be written is
 * logged and never stops the refund.
 */
export async function recordPaymentReversal(
  payment: IPayment,
  facts: { amount: number; reason?: string | null; actorId?: string | null }
): Promise<void> {
  try {
    const payouts = await releasedPayoutsFor(payment.pod_id);
    await PaymentReversalModel.updateOne(
      { payment_doc_id: payment._id },
      {
        $setOnInsert: {
          payment_id: payment.payment_id,
          invoice_no: payment.invoice_no ?? null,
          pod_id: payment.pod_id ?? null,
          amount: facts.amount,
          reason: facts.reason || null,
          reversed_by: facts.actorId ?? null,
          payouts,
        },
      },
      { upsert: true }
    );
    if (payouts.length === 0) return;
    logs.server.warn('payment', 'refund', {
      payment_id: payment.payment_id,
      pod_id: String(payment.pod_id),
      release_ids: payouts.map((payout) => payout.release_id),
      msg: 'booking refunded after payouts for its pod were released',
    });
  } catch (error) {
    logs.server.error('payment', 'refund', {
      error,
      payment_id: payment.payment_id,
      msg: 'the refund went ahead but its reversal record could not be written',
    });
  }
}

const payoutOut = (payout: IReversalPayout) => ({
  ...payout,
  released_at: payout.released_at?.toISOString() ?? null,
});

/** PaymentDetail.released_payouts: what a refund now would not bring back. */
export const releasedPayoutsOut = async (podId: string | null | undefined) =>
  (await releasedPayoutsFor(podId)).map(payoutOut);

/** PaymentDetail.reversal: the record of the refund, or null when Finance has not refunded it here. */
export async function reversalOut(paymentDocId: string) {
  const row = await PaymentReversalModel.findOne({ payment_doc_id: paymentDocId }).lean();
  if (!row) return null;
  return {
    id: String(row._id),
    amount: row.amount,
    reason: row.reason,
    payouts: row.payouts.map(payoutOut),
    created_at: row.created_at.toISOString(),
  };
}
