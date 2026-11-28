/**
 * Finance › Payroll › one run, after release: every salary's account, pay and
 * payout, and the one action each row offers — retry a failed or stalled
 * payout, check one Razorpay already has, or pay a salary HR held. Paying a
 * held salary is asserted to send nothing before its confirmation.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from './mocks/dialogs';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { mountRun, rowOf as rowAmong, runBase } from '../payroll-dom';
import { APPROVER_ID, heldStep, makeLine, makePayout, makeReleasedRun, payHeldMock, retryMock } from '../mocks/payroll.mock';

const paid = makeLine({
  id: 'line-paid',
  payout: makePayout({ status: 'PAID', utr: 'UTR778899', razorpay_payout_id: 'pout_paid', completed_at: '2026-11-30T05:00:00.000Z' }),
});
const failed = makeLine({
  id: 'line-failed',
  employee_name: 'Arjun Das',
  employee_code: 'EMP002',
  department: null,
  bank_last4: '4455',
  payout: makePayout({ status: 'FAILED', attempt: 2, failure_reason: 'Beneficiary account closed', razorpay_payout_id: 'pout_f' }),
});
const stalled = makeLine({ id: 'line-stalled', employee_name: 'Kavya Iyer', employee_code: 'EMP003', payout: makePayout({ razorpay_payout_id: null }) });
const inFlight = makeLine({ id: 'line-live', employee_name: 'Rohan Shah', employee_code: 'EMP004', payout: makePayout({ razorpay_payout_id: 'pout_live' }) });
const held = makeLine({ id: 'line-held', employee_name: 'Neha Gupta', employee_code: 'EMP005', bank_last4: null, bank_ifsc: null, hold: heldStep('Bank proof pending') });

const released = (configured = true) => runBase(makeReleasedRun(), configured);
const rowOf = (name: string) => rowAmong(name, 5);
const button = async (name: string, label: string) => within(await rowOf(name)).getByRole('button', { name: label });

beforeEach(() => {
  resetTableControls();
  resetUserContext();
  notifySuccess.mockClear();
  notifyError.mockClear();
  tableControls.rowsByKey = { hrPayrollLinesTable: [paid, failed, stalled, inFlight, held] };
  userContextControls.user = { user_id: 'user-fin-ravi', roles: ['FINANCE_MANAGER'] };
});

describe('the salaries table', () => {
  it('shows each salary’s account, pay and where its payout stands', async () => {
    mountRun(released());
    const meera = await rowOf('Meera Nair');
    const cell = (row: HTMLElement, field: string) => within(row).getByTestId(`cell-${field}`);
    expect(cell(meera, 'employee_name')).toHaveTextContent('EMP001 · Operations');
    expect(cell(meera, 'bank_last4')).toHaveTextContent('Ending 9012');
    expect(cell(meera, 'bank_ifsc')).toHaveTextContent('HDFC0001234');
    expect(cell(meera, 'net')).toHaveTextContent('₹90,000.00');
    expect(cell(meera, 'payout_status')).toHaveTextContent('Paid');
    expect(cell(meera, 'utr')).toHaveTextContent('UTR778899');
    expect(cell(meera, 'failure_reason')).toHaveTextContent('—');
    expect(cell(meera, 'hold')).toHaveTextContent('—');

    const arjun = await rowOf('Arjun Das');
    // No department: the code stands alone.
    expect(cell(arjun, 'employee_name')).toHaveTextContent(/EMP002$/);
    expect(cell(arjun, 'payout_status')).toHaveTextContent('FailedAttempt 2');
    expect(cell(arjun, 'failure_reason')).toHaveTextContent('Beneficiary account closed');
    expect(cell(arjun, 'utr')).toHaveTextContent('—');

    const neha = await rowOf('Neha Gupta');
    expect(cell(neha, 'hold')).toHaveTextContent('HeldBank proof pending');
    expect(cell(neha, 'bank_last4')).toHaveTextContent('—');
    expect(cell(neha, 'bank_ifsc')).toHaveTextContent('—');
    expect(cell(neha, 'payout_status')).toHaveTextContent('Not sent yet');
  });

  it('offers Retry only where a payout can be retried, a status check where Razorpay has it, and nothing once paid', async () => {
    mountRun(released());
    expect(await button('Arjun Das', 'Retry payout')).toBeEnabled();
    expect(await button('Kavya Iyer', 'Retry payout')).toBeEnabled();
    expect(await button('Rohan Shah', 'Check status')).toBeEnabled();
    expect(await button('Neha Gupta', 'Pay held salary')).toBeEnabled();
    const meera = await rowOf('Meera Nair');
    expect(within(meera).queryByRole('button')).not.toBeInTheDocument();
    expect(within(meera).getByTestId('cell-actions')).toHaveTextContent('—');
  });

  it('retries a failed payout and announces it', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([...released(), retryMock({ sent })]);
    fireEvent.click(await button('Arjun Das', 'Retry payout'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Payout updated. It shows as paid once Razorpay confirms it.'));
    expect(sent).toEqual([{ line_id: 'line-failed' }]);
  });

  it('shows a refused retry as an error', async () => {
    mountRun([...released(), retryMock({ fail: 'This salary is already paid' })]);
    fireEvent.click(await button('Rohan Shah', 'Check status'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('This salary is already paid'));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps every button unpressable while payouts are not set up', async () => {
    mountRun(released(false));
    expect(await button('Arjun Das', 'Retry payout')).toBeDisabled();
    expect(await button('Neha Gupta', 'Pay held salary')).toBeDisabled();
  });

  it('gives a read-only seat no actions at all', async () => {
    userContextControls.user = { user_id: 'user-analyst', roles: ['FINANCE_USER'] };
    mountRun(released());
    await rowOf('Meera Nair');
    expect(within(screen.getByTestId('duncit-table')).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('paying a held salary', () => {
  const openPayHeld = async () => {
    fireEvent.click(await button('Neha Gupta', 'Pay held salary'));
    return screen.findByRole('dialog', { name: "Pay Neha Gupta's held salary?" });
  };

  it('says who is paid and how much, and sends nothing until confirmed', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([...released(), payHeldMock({ sent })]);
    const dialog = await openPayHeld();
    expect(dialog).toHaveTextContent('₹90,000.00 for November 2026. Pay it only once the reason HR gave for holding it is fixed.');
    expect(dialog).toHaveTextContent(/bank account is read again from the HR record/);
    expect(sent).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Pay salary' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Held salary released for payment.'));
    expect(sent).toEqual([{ line_id: 'line-held', note: null }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('sends the note when one is written', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([...released(), payHeldMock({ sent })]);
    const dialog = await openPayHeld();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Note/ }), { target: { value: 'Bank proof received' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pay salary' }));
    await waitFor(() => expect(sent).toEqual([{ line_id: 'line-held', note: 'Bank proof received' }]));
  });

  it('pays nothing when cancelled', async () => {
    const sent: Array<Record<string, unknown>> = [];
    mountRun([...released(), payHeldMock({ sent })]);
    const dialog = await openPayHeld();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toHaveLength(0);
  });

  it('is closed to the person who approved the run, who may still retry a payout', async () => {
    userContextControls.user = { user_id: APPROVER_ID, roles: ['FINANCE_MANAGER'] };
    mountRun(released());
    expect(await button('Neha Gupta', 'Pay held salary')).toBeDisabled();
    expect(await button('Arjun Das', 'Retry payout')).toBeEnabled();
  });
});
