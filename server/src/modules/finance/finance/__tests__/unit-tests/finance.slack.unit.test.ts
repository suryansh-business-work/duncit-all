/**
 * Finance's Slack alert hooks. What matters: each money event is announced with
 * the right event key, record id, reference and Finance page, the amount is
 * shown in rupees with Finance's own currency symbol (paise converted), missing
 * values stay empty instead of crashing, and a settings read failure still
 * posts the alert (without a symbol / without the amount line).
 */
const queueSlackAlert = jest.fn();
const getFinanceSettings = jest.fn();

jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({
  queueSlackAlert: (...args: unknown[]) => queueSlackAlert(...args),
}));
jest.mock('../../finance.model', () => ({
  getFinanceSettings: () => getFinanceSettings(),
}));

import {
  announceBackoutRefundDue,
  announceBackoutRefundReminder,
  announceBookingFailed,
  announceExpenseClaim,
  announcePaymentClaim,
  announcePaymentReleases,
  announcePayoutReversed,
  announcePayrollApproved,
  announcePayrollPayoutFailed,
  announceRefundRefused,
  announceRefundStuck,
  announceTransferFailed,
  announceWithdrawalFailed,
  announceWithdrawalRequested,
} from '../../finance.slack';

const F = (key: string) => `email.slackAlert.field.${key}`;
const flush = () => new Promise((resolve) => setImmediate(resolve));

/** The single notice queued by the call under test. */
async function queued() {
  await flush();
  expect(queueSlackAlert).toHaveBeenCalledTimes(1);
  return queueSlackAlert.mock.calls[0][0];
}

beforeEach(() => {
  queueSlackAlert.mockReset();
  getFinanceSettings.mockReset().mockResolvedValue({ currency_symbol: '₹' });
});

describe('amount label (money / queueWithAmount)', () => {
  it('prepends the amount in Finance currency before the event fields', async () => {
    announceRefundRefused({ entityId: 'e1', reference: 'r1', path: '/p', amount: 1250, reason: 'Refused', name: 'Asha' });
    const notice = await queued();
    expect(notice.fields).toEqual([
      { label: F('amount'), value: '₹1250.00' },
      { label: F('user'), value: 'Asha' },
    ]);
  });

  it('uses no symbol when the settings read fails', async () => {
    getFinanceSettings.mockRejectedValue(new Error('db down'));
    announceRefundRefused({ entityId: 'e1', reference: 'r1', path: '/p', amount: 10, reason: 'x' });
    expect((await queued()).fields[0]).toEqual({ label: F('amount'), value: '10.00' });
  });

  it('uses no symbol when settings carry none', async () => {
    getFinanceSettings.mockResolvedValue({});
    announceRefundRefused({ entityId: 'e1', reference: 'r1', path: '/p', amount: 3.456, reason: 'x' });
    expect((await queued()).fields[0].value).toBe('3.46');
  });

  it('shows 0.00 for a non-numeric amount', async () => {
    announceRefundRefused({ entityId: 'e1', reference: 'r1', path: '/p', amount: Number.NaN, reason: 'x' });
    expect((await queued()).fields[0].value).toBe('₹0.00');
  });

  it('still queues the notice, without the amount line, when building the label throws', async () => {
    // A settings row whose symbol getter throws makes money() reject past its own catch.
    getFinanceSettings.mockResolvedValue({
      get currency_symbol(): string {
        throw new Error('bad row');
      },
    });
    announceExpenseClaim({ id: 'x1', claim_id: 'EXP-1', amount: 5, category: 'TRAVEL' });
    const notice = await queued();
    expect(notice.fields).toEqual([
      { label: F('employee'), value: undefined },
      { label: F('category'), value: 'TRAVEL' },
    ]);
  });
});

describe('withdrawals', () => {
  const row = {
    withdrawal_id: 'WD-1',
    amount: 500,
    beneficiary_name: 'Host A',
    beneficiary_email: 'a@x.com',
    withdrawer_role: 'HOST',
    payout_method: 'BANK',
    allocations: [{ pod_id: { toString: () => 'pod9' } }],
  };

  it('announces a request on the pod withdrawals page', async () => {
    announceWithdrawalRequested(row);
    expect(await queued()).toEqual({
      event: 'FINANCE_WITHDRAWAL_REQUESTED',
      entityId: 'WD-1',
      reference: 'WD-1',
      path: '/withdrawals/pod9',
      fields: [
        { label: F('amount'), value: '₹500.00' },
        { label: F('beneficiary'), value: 'Host A' },
        { label: F('email'), value: 'a@x.com' },
        { label: F('role'), value: 'HOST' },
        { label: F('method'), value: 'BANK' },
      ],
    });
  });

  it.each([
    ['no allocations', null],
    ['empty allocations', []],
    ['an allocation without a pod', [{}]],
  ])('falls back to the withdrawals list with %s', async (_label, allocations) => {
    announceWithdrawalRequested({ withdrawal_id: 'WD-2', amount: 1, allocations });
    expect((await queued()).path).toBe('/withdrawals');
  });

  it('announces a failed payout with its reason and attempt', async () => {
    announceWithdrawalFailed({ ...row, payout: { failure_reason: 'IFSC invalid', attempt: 2 } });
    const notice = await queued();
    expect(notice).toMatchObject({
      event: 'FINANCE_WITHDRAWAL_FAILED',
      entityId: 'WD-1',
      reference: 'WD-1',
      path: '/withdrawals/pod9',
      summary: 'IFSC invalid',
    });
    expect(notice.fields).toEqual([
      { label: F('amount'), value: '₹500.00' },
      { label: F('beneficiary'), value: 'Host A' },
      { label: F('method'), value: 'BANK' },
      { label: F('attempt'), value: 2 },
    ]);
  });

  it('leaves reason and attempt empty when the payout block is missing', async () => {
    announceWithdrawalFailed({ withdrawal_id: 'WD-3', amount: 1, payout: null });
    const notice = await queued();
    expect(notice.summary).toBeUndefined();
    expect(notice.fields[3]).toEqual({ label: F('attempt'), value: undefined });
  });
});

describe('announceTransferFailed', () => {
  it('links the send-money logs with every transfer detail', async () => {
    announceTransferFailed({
      transfer_id: 'TR-1',
      amount: 99,
      recipient_name: 'Vendor',
      category: 'VENDOR',
      reason: 'Rent',
      initiated_by_name: 'Ops',
      payout: { failure_reason: 'Account closed', attempt: 1 },
    });
    expect(await queued()).toEqual({
      event: 'FINANCE_SEND_MONEY_FAILED',
      entityId: 'TR-1',
      reference: 'TR-1',
      path: '/send-money/logs',
      summary: 'Account closed',
      fields: [
        { label: F('amount'), value: '₹99.00' },
        { label: F('beneficiary'), value: 'Vendor' },
        { label: F('category'), value: 'VENDOR' },
        { label: F('reason'), value: 'Rent' },
        { label: F('initiatedBy'), value: 'Ops' },
        { label: F('attempt'), value: 1 },
      ],
    });
  });

  it('copes with no payout block', async () => {
    announceTransferFailed({ transfer_id: 'TR-2', amount: 1 });
    const notice = await queued();
    expect(notice.summary).toBeUndefined();
    expect(notice.fields[5]).toEqual({ label: F('attempt'), value: undefined });
  });
});

describe('announcePayoutReversed', () => {
  it.each([
    ['WITHDRAWAL', '/withdrawals/logs'],
    ['SEND_MONEY', '/send-money/logs'],
    ['PAYROLL', '/payroll'],
    ['SOMETHING_ELSE', '/withdrawals/logs'],
  ])('routes a %s reversal to %s, once per record', async (kind, path) => {
    announcePayoutReversed(kind, 'rec1', 'Bank reversed', 'Asha', 40);
    expect(await queued()).toEqual({
      event: 'FINANCE_PAYOUT_REVERSED',
      entityId: 'rec1',
      reference: 'rec1',
      path,
      summary: 'Bank reversed',
      fields: [
        { label: F('amount'), value: '₹40.00' },
        { label: F('kind'), value: kind },
        { label: F('beneficiary'), value: 'Asha' },
      ],
      once: true,
    });
  });
});

describe('announcePaymentReleases', () => {
  it('posts nothing for an empty batch', async () => {
    announcePaymentReleases([]);
    await flush();
    expect(queueSlackAlert).not.toHaveBeenCalled();
    expect(getFinanceSettings).not.toHaveBeenCalled();
  });

  it('lists every payout and the batch total in one post', async () => {
    announcePaymentReleases([
      { release_id: 'R1', batch_id: 'B1', pod_id: 'p1', kind: 'HOST', pod_title: 'Pottery', beneficiary_name: 'Asha', amount_requested: 100 },
      { release_id: 'R2', batch_id: 'B1', pod_id: 'p1', kind: 'VENUE', beneficiary_name: null, amount_requested: 50.5 },
      { release_id: 'R3', kind: 'CLUB', beneficiary_name: 'Club', amount_requested: null },
    ]);
    expect(await queued()).toEqual({
      event: 'FINANCE_PAYMENT_RELEASE_SUBMITTED',
      entityId: 'B1',
      reference: 'R1',
      path: '/payment-release/B1',
      summary: 'HOST: Asha ₹100.00\nVENUE:  ₹50.50\nCLUB: Club ₹0.00',
      fields: [
        { label: F('pod'), value: 'Pottery' },
        { label: F('amount'), value: '₹150.50' },
      ],
    });
  });

  it('keys the batch by pod id when there is no batch id', async () => {
    announcePaymentReleases([{ release_id: 'R1', batch_id: '', pod_id: { toString: () => 'pod7' }, kind: 'HOST', amount_requested: 1 }]);
    const notice = await queued();
    expect(notice.entityId).toBe('pod7');
    expect(notice.path).toBe('/payment-release/pod7');
  });

  it('keys the batch by release id when there is neither, and drops the symbol if settings fail', async () => {
    getFinanceSettings.mockRejectedValue(new Error('down'));
    announcePaymentReleases([{ release_id: 'R9', kind: 'HOST', amount_requested: 2 }]);
    const notice = await queued();
    expect(notice.entityId).toBe('R9');
    expect(notice.summary).toBe('HOST:  2.00');
    expect(notice.fields[1]).toEqual({ label: F('amount'), value: '2.00' });
  });
});

describe('payroll', () => {
  it('announces an approved run with net pay converted from paise', async () => {
    announcePayrollApproved({
      _id: { toString: () => 'run1' },
      month: '2026-11',
      totals: { net_paise: 1234567, employees: 12 },
      approved: { by: { name: 'CFO' } },
    });
    expect(await queued()).toEqual({
      event: 'FINANCE_PAYROLL_APPROVED',
      entityId: 'run1',
      reference: '2026-11',
      path: '/payroll/run1',
      fields: [
        { label: F('amount'), value: '₹12345.67' },
        { label: F('month'), value: '2026-11' },
        { label: F('employees'), value: 12 },
        { label: F('approvedBy'), value: 'CFO' },
      ],
    });
  });

  it('leaves the approver empty and shows 0.00 when net pay is missing', async () => {
    announcePayrollApproved({ _id: 'run2', month: '2026-10', totals: { net_paise: undefined as unknown as number, employees: 0 }, approved: null });
    const notice = await queued();
    expect(notice.fields[0].value).toBe('₹0.00');
    expect(notice.fields[3]).toEqual({ label: F('approvedBy'), value: undefined });
  });

  it('announces a failed payroll payout on its run', async () => {
    announcePayrollPayoutFailed({ _id: 'line1', run_id: 'run1', month: '2026-11', employee: { name: 'Ravi' }, net_paise: 5000000 }, 'Bank down');
    expect(await queued()).toEqual({
      event: 'FINANCE_PAYROLL_PAYOUT_FAILED',
      entityId: 'line1',
      reference: '2026-11 · Ravi',
      path: '/payroll/run1',
      summary: 'Bank down',
      fields: [
        { label: F('amount'), value: '₹50000.00' },
        { label: F('employee'), value: 'Ravi' },
        { label: F('month'), value: '2026-11' },
      ],
    });
  });

  it.each([null, undefined])('shows 0.00 when the line net pay is %s', async (net) => {
    announcePayrollPayoutFailed({ _id: 'l', run_id: 'r', month: 'm', employee: { name: 'n' }, net_paise: net }, 'x');
    expect((await queued()).fields[0].value).toBe('₹0.00');
  });
});

describe('announceRefundStuck', () => {
  it('links the payment log page, once per refund', async () => {
    announceRefundStuck({ _id: 'rf1', payment_id: 'pay_1', payment_doc_id: 'doc1', amount_paise: 25050, source: 'POD', last_error: 'timeout' });
    expect(await queued()).toEqual({
      event: 'FINANCE_REFUND_STUCK',
      entityId: 'rf1',
      reference: 'pay_1',
      path: '/payment-logs/doc1',
      summary: 'timeout',
      fields: [
        { label: F('amount'), value: '₹250.50' },
        { label: F('source'), value: 'POD' },
        { label: F('paymentId'), value: 'pay_1' },
      ],
      once: true,
    });
  });

  it('falls back to the payment logs list without a payment doc', async () => {
    announceRefundStuck({ _id: 'rf2', payment_id: 'pay_2', amount_paise: 100, source: 'RENTAL' });
    expect((await queued()).path).toBe('/payment-logs');
  });
});

describe('announceRefundRefused', () => {
  it('passes the caller path and reason through', async () => {
    announceRefundRefused({ entityId: 'o1', reference: 'ORD-1', path: '/orders/o1', amount: 20, reason: 'Gateway refused', name: 'Meera' });
    expect(await queued()).toEqual({
      event: 'FINANCE_REFUND_REFUSED',
      entityId: 'o1',
      reference: 'ORD-1',
      path: '/orders/o1',
      summary: 'Gateway refused',
      fields: [
        { label: F('amount'), value: '₹20.00' },
        { label: F('user'), value: 'Meera' },
      ],
    });
  });
});

describe('announcePaymentClaim', () => {
  const claim = { caseId: 'c1', ticketNo: 'FP-ABC', paymentId: 'pay_9', amount: 300, name: 'Kiran', evidence: 'SCREENSHOT' };

  it('uses the ticket number as the reference and links the case', async () => {
    announcePaymentClaim(claim);
    expect(await queued()).toEqual({
      event: 'FINANCE_PAYMENT_CLAIM',
      entityId: 'c1',
      reference: 'FP-ABC',
      path: '/failed-payments/c1',
      fields: [
        { label: F('amount'), value: '₹300.00' },
        { label: F('user'), value: 'Kiran' },
        { label: F('paymentId'), value: 'pay_9' },
        { label: F('kind'), value: 'SCREENSHOT' },
        { label: F('ticket'), value: 'FP-ABC' },
      ],
    });
  });

  it('falls back to the payment id when there is no ticket number', async () => {
    announcePaymentClaim({ ...claim, ticketNo: '' });
    expect((await queued()).reference).toBe('pay_9');
  });
});

describe('announceBookingFailed', () => {
  it('announces once per case with the error as summary', async () => {
    announceBookingFailed({ caseId: 'c2', paymentId: 'pay_2', amount: 799, name: null, error: 'Pod full' });
    expect(await queued()).toEqual({
      event: 'FINANCE_BOOKING_FAILED',
      entityId: 'c2',
      reference: 'pay_2',
      path: '/failed-payments/c2',
      summary: 'Pod full',
      fields: [
        { label: F('amount'), value: '₹799.00' },
        { label: F('user'), value: null },
      ],
      once: true,
    });
  });
});

describe('announceBackoutRefundDue', () => {
  it('uses the refund amount and links the backout request', async () => {
    announceBackoutRefundDue({ _id: 'b1', backout_no: 'BO-1', refund_amount: 150, payment_amount: 200 }, 'Pottery');
    expect(await queued()).toEqual({
      event: 'FINANCE_BACKOUT_REFUND_DUE',
      entityId: 'b1',
      reference: 'BO-1',
      path: '/backout-refunds/b1',
      fields: [
        { label: F('amount'), value: '₹150.00' },
        { label: F('pod'), value: 'Pottery' },
      ],
    });
  });

  it('falls back to the payment amount when no refund amount is set', async () => {
    announceBackoutRefundDue({ _id: 'b2', backout_no: 'BO-2', refund_amount: null, payment_amount: 200 }, null);
    expect((await queued()).fields).toEqual([
      { label: F('amount'), value: '₹200.00' },
      { label: F('pod'), value: null },
    ]);
  });
});

describe('announceBackoutRefundReminder', () => {
  it('asks for the same refund again, with the day to pay it by', async () => {
    const due = { _id: 'b3', backout_no: 'BO-3', payment_amount: 200, refund_due_at: new Date('2026-12-30T06:00:00Z') };
    announceBackoutRefundReminder(due, 'Pottery');
    const notice = await queued();
    expect(notice).toMatchObject({ event: 'FINANCE_BACKOUT_REFUND_DUE', reference: 'BO-3', path: '/backout-refunds/b3' });
    expect(notice.summary).toMatch(/^Not refunded yet\. Pay it by .*30.*2026\.$/);
    expect(notice.fields[0]).toEqual({ label: F('amount'), value: '₹200.00' });
    queueSlackAlert.mockClear();
    announceBackoutRefundReminder({ ...due, refund_amount: 150 }, null);
    expect((await queued()).fields[0].value).toBe('₹150.00');
  });
});

describe('announceExpenseClaim', () => {
  it('opens the pending tab of employee expenses', async () => {
    announceExpenseClaim({ id: 'x1', claim_id: 'EXP-1', amount: 450, category: 'TRAVEL', employee_name: 'Neha', title: 'Cab to venue' });
    expect(await queued()).toEqual({
      event: 'FINANCE_EXPENSE_CLAIM',
      entityId: 'x1',
      reference: 'EXP-1',
      path: '/employee-expenses',
      query: { selectedtab: 'pending' },
      summary: 'Cab to venue',
      fields: [
        { label: F('amount'), value: '₹450.00' },
        { label: F('employee'), value: 'Neha' },
        { label: F('category'), value: 'TRAVEL' },
      ],
    });
  });
});
