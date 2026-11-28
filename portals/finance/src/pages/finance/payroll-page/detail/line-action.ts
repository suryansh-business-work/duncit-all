import type { HrPayrollRunStatus } from '@duncit/utils';
import type { PayrollLineRow } from '../queries';

/**
 * What Finance can do with one salary, from where its payout stands — the
 * server's own rules (payroll.release.ts):
 *  - RETRY: a FAILED payout (a new attempt), or a PROCESSING one that never
 *    reached Razorpay (resent under the same key, so it cannot pay twice);
 *  - REFRESH: a PROCESSING payout Razorpay knows about — ask where it stands;
 *  - PAY_HELD: a salary HR held, in a released run, with no payout yet.
 */
export type LineAction = 'RETRY' | 'REFRESH' | 'PAY_HELD' | 'NONE';

const PAYING_RUNS: ReadonlySet<HrPayrollRunStatus> = new Set(['RELEASED', 'COMPLETED']);

export function lineActionOf(line: Pick<PayrollLineRow, 'hold' | 'payout'>, runStatus: HrPayrollRunStatus): LineAction {
  const { hold, payout } = line;
  if (hold) return PAYING_RUNS.has(runStatus) && !payout ? 'PAY_HELD' : 'NONE';
  if (payout?.status === 'FAILED') return 'RETRY';
  if (payout?.status === 'PROCESSING') return payout.razorpay_payout_id ? 'REFRESH' : 'RETRY';
  return 'NONE';
}
