import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { SYSTEM_ACTOR } from './payout.audit';
import { SendMoneyTransferModel, type PayoutSubjectKind } from './payout.model';
import { isPayoutConfigured } from './razorpayX.gateway';
import { resumePayout } from './payout.refresh';
import { sendTransferPayout } from './sendMoney.service';
import { sendWithdrawalPayout } from './withdrawal.decision';

/**
 * The scheduled check on withdrawals and Send Money transfers still in flight.
 *
 * Razorpay's webhook is what normally settles them. When it never came, or the
 * server stopped between claiming a payout and hearing the answer, nobody but a
 * person pressing Retry would have asked again. Payroll has the same check in
 * its own scheduler.
 */
const SWEEP_INTERVAL_MS = 30 * 60_000;
const FIRST_SWEEP_DELAY_MS = 6 * 60_000;
/** The request itself is long over by then: what is still in flight waits for news that did not come. */
const STALE_MS = 30 * 60_000;

/** Ask about, or send again, every payout that has been in flight too long. Returns how many were looked at. */
export async function sweepStalePayouts(now = Date.now()): Promise<number> {
  const stale = { 'payout.status': 'PROCESSING', 'payout.initiated_at': { $lt: new Date(now - STALE_MS) } };
  const [withdrawals, transfers] = await Promise.all([
    WalletWithdrawalModel.distinct('withdrawal_id', { ...stale, status: 'PENDING' }),
    SendMoneyTransferModel.distinct('transfer_id', stale),
  ]);
  const jobs: { kind: PayoutSubjectKind; id: string; resend: () => Promise<void> }[] = [
    ...withdrawals.map((id) => ({ kind: 'WITHDRAWAL' as const, id, resend: () => sendWithdrawalPayout(id, SYSTEM_ACTOR) })),
    ...transfers.map((id) => ({ kind: 'SEND_MONEY' as const, id, resend: () => sendTransferPayout(id, SYSTEM_ACTOR) })),
  ];
  if (jobs.length === 0 || !(await isPayoutConfigured())) return 0;
  for (const { kind, id, resend } of jobs) {
    try {
      // eslint-disable-next-line no-await-in-loop -- one Razorpay question at a time
      await resumePayout(kind, id, SYSTEM_ACTOR, resend);
    } catch (error) {
      // One payout Razorpay will not answer for must not stop the rest; the next run asks again.
      logs.server.warn('finance.payouts', 'sweep', { error, kind, record_id: id });
    }
  }
  logs.server.info('finance.payouts', 'sweep', { checked: jobs.length });
  return jobs.length;
}

/** Every half hour, on the scheduler leader only (and never under tests). */
export function startPayoutSweep(): () => void {
  return startClusterJob({
    component: 'finance.payouts',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: () => sweepStalePayouts(),
  });
}
