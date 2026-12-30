import { GraphQLError } from 'graphql';
import { WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { SendMoneyTransferModel, type PayoutSubjectKind } from './payout.model';
import { HrPayrollLineModel } from '@modules/hr/payroll/payroll.model';
import { fetchPayout, findPayoutsByReference, payoutOutcomeOf } from './razorpayX.gateway';
import type { PayoutCollection, PayoutRecord } from './payout.run';
import { settlePayout, type SettleResult } from './payout.settle';
import type { PayoutActor } from './payout.audit';

/** Where each kind of payout is kept, and the id Razorpay knows it by. */
const RECORDS: Record<PayoutSubjectKind, { model: PayoutCollection; idField: string }> = {
  WITHDRAWAL: { model: WalletWithdrawalModel, idField: 'withdrawal_id' },
  SEND_MONEY: { model: SendMoneyTransferModel, idField: 'transfer_id' },
  PAYROLL: { model: HrPayrollLineModel, idField: 'line_ref' },
};

async function payoutOf(kind: PayoutSubjectKind, recordId: string): Promise<PayoutRecord['payout']> {
  const { model, idField } = RECORDS[kind];
  const row = (await model.findOne({ [idField]: recordId }).select('payout').lean()) as PayoutRecord | null;
  return row?.payout;
}

/**
 * Ask Razorpay where a payout stands and apply the answer.
 *
 * The webhook is the normal route; this is the other half of it for a delivery
 * that never arrived (or arrived while the server was down). It goes through the
 * same {@link settlePayout}, so refreshing a payout the webhook already settled
 * changes nothing.
 */
export async function refreshPayoutStatus(kind: PayoutSubjectKind, recordId: string, actor: PayoutActor): Promise<SettleResult> {
  const payout = await payoutOf(kind, recordId);
  const payoutId = payout?.razorpay_payout_id ?? '';
  if (!payoutId || payout?.status !== 'PROCESSING') {
    throw new GraphQLError('There is no payout in progress to refresh.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const remote = await fetchPayout(payoutId);
  const outcome = payoutOutcomeOf(remote.status);
  if (outcome === 'PROCESSING') return 'IGNORED';
  return settlePayout({
    kind,
    recordId,
    outcome,
    razorpayPayoutId: payoutId,
    utr: remote.utr,
    failureReason: remote.failure_reason || `Razorpay reported the payout as ${remote.status}.`,
    dedupeKey: `refresh:${payoutId}:${outcome}`,
    actor,
  });
}

/**
 * Get a payout that is still in flight moving again.
 *
 * With a Razorpay id there is nothing to send: ask where it stands. Without one
 * the request may or may not have arrived, so Razorpay is asked for it by our
 * reference first. Only when it has none is the payout sent again, under the
 * SAME key.
 */
export async function resumePayout(kind: PayoutSubjectKind, recordId: string, actor: PayoutActor, resend: () => Promise<void>): Promise<void> {
  const payout = await payoutOf(kind, recordId);
  if (payout?.status !== 'PROCESSING') return;
  if (!payout.razorpay_payout_id) {
    const earlier = new Set(payout.previous_payout_ids);
    const sent = (await findPayoutsByReference(recordId)).find((found) => !earlier.has(found.id));
    if (!sent) return resend();
    const { model, idField } = RECORDS[kind];
    await model.updateOne(
      { [idField]: recordId, 'payout.status': 'PROCESSING', 'payout.attempt': payout.attempt, 'payout.razorpay_payout_id': '' },
      { $set: { 'payout.razorpay_payout_id': sent.id } }
    );
  }
  await refreshPayoutStatus(kind, recordId, actor);
}
