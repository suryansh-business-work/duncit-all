import { queueSlackAlert, type SlackAlertNotice } from '@modules/platform/slack/alerts/slackAlert.notify';
import { appDate } from '@utils/app-time';
import { getFinanceSettings } from './finance.model';

/**
 * Finance's Slack alerts, one function per event, each called once its record is
 * saved. All fire and forget: a money flow never waits on, or fails over, Slack.
 *
 * Links open the Finance page where the thing is acted on — the pod's
 * withdrawals (approve / retry / reject live there), the payment's log (refund
 * retry), the case, the run, the release batch.
 */

const F = (key: string) => `email.slackAlert.field.${key}`;

/** "₹1,250.00" in Finance's own currency symbol. Rupees in, never paise. */
async function money(amount: number | null | undefined): Promise<string> {
  const symbol = (await getFinanceSettings().catch(() => null))?.currency_symbol ?? '';
  return `${symbol}${(Number(amount) || 0).toFixed(2)}`;
}

const paiseToRupees = (paise: number | null | undefined): number => (Number(paise) || 0) / 100;

/** Resolve the amount, then queue. */
function queueWithAmount(notice: SlackAlertNotice & Required<Pick<SlackAlertNotice, 'fields'>>, amount: number | null | undefined): void {
  money(amount)
    .then((label) => queueSlackAlert({ ...notice, fields: [{ label: F('amount'), value: label }, ...notice.fields] }))
    .catch(() => queueSlackAlert(notice));
}

interface WithdrawalLike {
  withdrawal_id: string;
  amount: number;
  beneficiary_name?: string | null;
  beneficiary_email?: string | null;
  withdrawer_role?: string | null;
  payout_method?: string | null;
  allocations?: ReadonlyArray<{ pod_id?: unknown }> | null;
}

/** The pod page that holds the withdrawal's approve / retry buttons; the list when it spans no pod. */
const withdrawalPath = (row: WithdrawalLike): string => {
  const podId = row.allocations?.[0]?.pod_id;
  return podId ? `/withdrawals/${String(podId)}` : '/withdrawals';
};

export function announceWithdrawalRequested(row: WithdrawalLike): void {
  queueWithAmount(
    {
      event: 'FINANCE_WITHDRAWAL_REQUESTED',
      entityId: row.withdrawal_id,
      reference: row.withdrawal_id,
      path: withdrawalPath(row),
      fields: [
        { label: F('beneficiary'), value: row.beneficiary_name },
        { label: F('email'), value: row.beneficiary_email },
        { label: F('role'), value: row.withdrawer_role },
        { label: F('method'), value: row.payout_method },
      ],
    },
    row.amount
  );
}

export function announceWithdrawalFailed(row: WithdrawalLike & { payout?: { failure_reason?: string; attempt?: number } | null }): void {
  queueWithAmount(
    {
      event: 'FINANCE_WITHDRAWAL_FAILED',
      entityId: row.withdrawal_id,
      reference: row.withdrawal_id,
      path: withdrawalPath(row),
      summary: row.payout?.failure_reason,
      fields: [
        { label: F('beneficiary'), value: row.beneficiary_name },
        { label: F('method'), value: row.payout_method },
        { label: F('attempt'), value: row.payout?.attempt },
      ],
    },
    row.amount
  );
}

export function announceTransferFailed(row: {
  transfer_id: string;
  amount: number;
  recipient_name?: string | null;
  category?: string | null;
  reason?: string | null;
  initiated_by_name?: string | null;
  payout?: { failure_reason?: string; attempt?: number } | null;
}): void {
  queueWithAmount(
    {
      event: 'FINANCE_SEND_MONEY_FAILED',
      entityId: row.transfer_id,
      reference: row.transfer_id,
      path: '/send-money/logs',
      summary: row.payout?.failure_reason,
      fields: [
        { label: F('beneficiary'), value: row.recipient_name },
        { label: F('category'), value: row.category },
        { label: F('reason'), value: row.reason },
        { label: F('initiatedBy'), value: row.initiated_by_name },
        { label: F('attempt'), value: row.payout?.attempt },
      ],
    },
    row.amount
  );
}

const REVERSAL_PATH: Record<string, string> = {
  WITHDRAWAL: '/withdrawals/logs',
  SEND_MONEY: '/send-money/logs',
  PAYROLL: '/payroll',
};

/** The bank reversed a payout we had already marked PAID. Once per record. */
export function announcePayoutReversed(kind: string, recordId: string, reason: string, name: string, amount: number): void {
  queueWithAmount(
    {
      event: 'FINANCE_PAYOUT_REVERSED',
      entityId: recordId,
      reference: recordId,
      path: REVERSAL_PATH[kind] ?? '/withdrawals/logs',
      summary: reason,
      fields: [
        { label: F('kind'), value: kind },
        { label: F('beneficiary'), value: name },
      ],
      once: true,
    },
    amount
  );
}

/** One post per pod's batch, listing every payout waiting in it. */
export function announcePaymentReleases(
  releases: ReadonlyArray<{
    release_id: string;
    batch_id?: string | null;
    pod_id?: unknown;
    kind: string;
    pod_title?: string | null;
    beneficiary_name?: string | null;
    amount_requested?: number | null;
  }>
): void {
  if (releases.length === 0) return;
  const first = releases[0];
  const batch = first.batch_id || String(first.pod_id ?? first.release_id);
  getFinanceSettings()
    .then((fs) => fs.currency_symbol)
    .catch(() => '')
    .then((symbol) => {
      const lines = releases.map(
        (r) => `${r.kind}: ${r.beneficiary_name ?? ''} ${symbol}${(Number(r.amount_requested) || 0).toFixed(2)}`
      );
      const total = releases.reduce((sum, r) => sum + (Number(r.amount_requested) || 0), 0);
      queueSlackAlert({
        event: 'FINANCE_PAYMENT_RELEASE_SUBMITTED',
        entityId: batch,
        reference: first.release_id,
        path: `/payment-release/${batch}`,
        summary: lines.join('\n'),
        fields: [
          { label: F('pod'), value: first.pod_title },
          { label: F('amount'), value: `${symbol}${total.toFixed(2)}` },
        ],
      });
    });
}

export function announcePayrollApproved(run: {
  _id: unknown;
  month: string;
  totals: { net_paise: number; employees: number };
  approved?: { by?: { name?: string | null } | null } | null;
}): void {
  const id = String(run._id);
  queueWithAmount(
    {
      event: 'FINANCE_PAYROLL_APPROVED',
      entityId: id,
      reference: run.month,
      path: `/payroll/${id}`,
      fields: [
        { label: F('month'), value: run.month },
        { label: F('employees'), value: run.totals.employees },
        { label: F('approvedBy'), value: run.approved?.by?.name },
      ],
    },
    paiseToRupees(run.totals.net_paise)
  );
}

export function announcePayrollPayoutFailed(
  line: { _id: unknown; run_id: unknown; month: string; employee: { name: string }; net_paise?: number | null },
  reason: string
): void {
  queueWithAmount(
    {
      event: 'FINANCE_PAYROLL_PAYOUT_FAILED',
      entityId: String(line._id),
      reference: `${line.month} · ${line.employee.name}`,
      path: `/payroll/${String(line.run_id)}`,
      summary: reason,
      fields: [
        { label: F('employee'), value: line.employee.name },
        { label: F('month'), value: line.month },
      ],
    },
    line.net_paise == null ? null : paiseToRupees(line.net_paise)
  );
}

/** A gateway refund ran out of retries and now needs a person. Once per refund. */
export function announceRefundStuck(record: {
  _id: unknown;
  payment_id: string;
  payment_doc_id?: unknown;
  amount_paise: number;
  source: string;
  last_error?: string | null;
}): void {
  queueWithAmount(
    {
      event: 'FINANCE_REFUND_STUCK',
      entityId: String(record._id),
      reference: record.payment_id,
      path: record.payment_doc_id ? `/payment-logs/${String(record.payment_doc_id)}` : '/payment-logs',
      summary: record.last_error,
      fields: [
        { label: F('source'), value: record.source },
        { label: F('paymentId'), value: record.payment_id },
      ],
      once: true,
    },
    paiseToRupees(record.amount_paise)
  );
}

/** A refund the gateway refused outright — the three Finance desk alerts. */
export function announceRefundRefused(input: {
  entityId: string;
  reference: string;
  path: string;
  amount: number;
  reason: string;
  name?: string | null;
}): void {
  queueWithAmount(
    {
      event: 'FINANCE_REFUND_REFUSED',
      entityId: input.entityId,
      reference: input.reference,
      path: input.path,
      summary: input.reason,
      fields: [{ label: F('user'), value: input.name }],
    },
    input.amount
  );
}

export function announcePaymentClaim(input: {
  caseId: string;
  ticketNo: string;
  paymentId: string;
  amount: number;
  name?: string | null;
  evidence: string;
}): void {
  queueWithAmount(
    {
      event: 'FINANCE_PAYMENT_CLAIM',
      entityId: input.caseId,
      reference: input.ticketNo || input.paymentId,
      path: `/failed-payments/${input.caseId}`,
      fields: [
        { label: F('user'), value: input.name },
        { label: F('paymentId'), value: input.paymentId },
        { label: F('kind'), value: input.evidence },
        { label: F('ticket'), value: input.ticketNo },
      ],
    },
    input.amount
  );
}

/** Money captured, booking not written. Once per payment — the sweep re-opens the same case. */
export function announceBookingFailed(input: {
  caseId: string;
  paymentId: string;
  amount: number;
  name?: string | null;
  error: string;
}): void {
  queueWithAmount(
    {
      event: 'FINANCE_BOOKING_FAILED',
      entityId: input.caseId,
      reference: input.paymentId,
      path: `/failed-payments/${input.caseId}`,
      summary: input.error,
      fields: [{ label: F('user'), value: input.name }],
      once: true,
    },
    input.amount
  );
}

interface BackoutRefundLike {
  _id: unknown;
  backout_no: string;
  refund_amount?: number | null;
  payment_amount?: number | null;
}

const backoutRefundNotice = (request: BackoutRefundLike, podTitle: string | null | undefined) => ({
  event: 'FINANCE_BACKOUT_REFUND_DUE' as const,
  entityId: String(request._id),
  reference: request.backout_no,
  path: `/backout-refunds/${String(request._id)}`,
  fields: [{ label: F('pod'), value: podTitle }],
});

export function announceBackoutRefundDue(request: BackoutRefundLike, podTitle: string | null | undefined): void {
  queueWithAmount(backoutRefundNotice(request, podTitle), request.refund_amount ?? request.payment_amount);
}

/** The same refund, still unpaid as its due date comes up. Sent once: the sweep claims it first. */
export function announceBackoutRefundReminder(
  request: BackoutRefundLike & { refund_due_at?: Date | null },
  podTitle: string | null | undefined
): void {
  queueWithAmount(
    { ...backoutRefundNotice(request, podTitle), summary: `Not refunded yet. Pay it by ${appDate(request.refund_due_at)}.` },
    request.refund_amount ?? request.payment_amount
  );
}

export function announceExpenseClaim(claim: {
  id: string;
  claim_id: string;
  amount: number;
  category: string;
  employee_name?: string | null;
  title?: string | null;
}): void {
  queueWithAmount(
    {
      event: 'FINANCE_EXPENSE_CLAIM',
      entityId: claim.id,
      reference: claim.claim_id,
      path: '/employee-expenses',
      query: { selectedtab: 'pending' },
      summary: claim.title,
      fields: [
        { label: F('employee'), value: claim.employee_name },
        { label: F('category'), value: claim.category },
      ],
    },
    claim.amount
  );
}
