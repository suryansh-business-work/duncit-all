import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import PayrollRunPage from '../../../src/pages/payroll/run/PayrollRunPage';
import type { PayrollRunDetail } from '../../../src/pages/payroll/queries';
import { renderWithProviders } from '../../testkit';
import {
  approveRunMock,
  collectToasts,
  payrollHistoryMock,
  payrollRunMock,
  payrollRunRecord,
  payrollStep,
  recomputeRunMock,
  refusal,
  returnRunMock,
} from '../../mocks';

// The salary grid pages through the server; PayrollRunFlow.test drives it through a stand-in.
vi.mock('../../../src/pages/payroll/run/PayrollLinesTable', () => ({ default: () => <div>SALARIES TABLE</div> }));

let notices = collectToasts();
beforeEach(() => {
  notices = collectToasts();
  notices.start();
});
afterEach(() => notices.stop());

/** `history` replaces the default history answer; null leaves it unanswered. */
function renderRun(run: PayrollRunDetail, extra: MockedResponse[] = [], history: MockedResponse | null = payrollHistoryMock(run.id)) {
  return renderWithProviders(<></>, {
    initialEntries: [`/payroll/${run.id}`],
    mocks: [payrollRunMock(run), ...(history ? [history] : []), ...extra],
    routes: <Route path="/payroll/:runId" element={<ConfirmProvider><PayrollRunPage /></ConfirmProvider>} />,
  });
}

describe('PayrollRunPage', () => {
  it('offers Recompute, Delete and Approve on a draft, and its totals, salaries and history', async () => {
    renderRun(payrollRunRecord());
    expect(await screen.findByRole('heading', { name: 'Payroll for November 2026' })).toBeInTheDocument();
    expect(screen.getByTestId('hr-run-status')).toHaveTextContent('Draft');
    expect(screen.getByTestId('hr-run-recompute')).toBeEnabled();
    expect(screen.getByTestId('hr-run-delete')).toBeEnabled();
    expect(screen.getByTestId('hr-run-approve')).toBeEnabled();
    expect(screen.queryByTestId('hr-run-send-back')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hr-run-needs-recompute')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hr-run-payable')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('hr-run-totals')).getByText('₹5,50,000.00')).toBeInTheDocument();
    expect(screen.getByText('SALARIES TABLE')).toBeInTheDocument();
    expect(await screen.findByText('Recheck the October bonus')).toBeInTheDocument();
    expect(screen.getByText('Sent back to draft')).toBeInTheDocument();
    // An action this build has no label for reads as the server names it rather than vanishing.
    expect(screen.getByText('NOTE_ADDED')).toBeInTheDocument();
  });

  it('warns a draft whose inputs changed must be recomputed, and will not approve it until then', async () => {
    renderRun(payrollRunRecord({ needs_recompute: true }));
    expect(await screen.findByTestId('hr-run-needs-recompute')).toHaveTextContent('Recompute before approving.');
    expect(screen.getByTestId('hr-run-approve')).toBeDisabled();
    expect(screen.getByTestId('hr-run-recompute')).toBeEnabled();
  });

  it('approves with the revision on screen and the note for Finance, then shows what releasing pays', async () => {
    const run = payrollRunRecord();
    const approved = vi.fn(() => ({ data: { approveHrPayrollRun: { ...run, status: 'APPROVED', approved: payrollStep({ note: 'All checked' }), revision: 8 } } }));
    renderRun(run, [approveRunMock({ id: 'run1', expected_revision: 7, note: 'All checked' }, approved)]);
    fireEvent.click(await screen.findByTestId('hr-run-approve'));
    fireEvent.change(await screen.findByTestId('hr-run-approve-dialog-form-note'), { target: { value: ' All checked ' } });
    fireEvent.click(screen.getByTestId('hr-run-approve-dialog-form-submit'));
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('hr-run-send-back')).toBeInTheDocument();
    expect(screen.getByTestId('hr-run-waiting-finance')).toBeInTheDocument();
    expect(screen.getByTestId('hr-run-payable')).toHaveTextContent('10 salaries, ₹4,95,000.00 in all. Held salaries stay unpaid: 1.');
    expect(notices.toasts).toContainEqual(expect.objectContaining({ severity: 'success' }));
  });

  it('approves with no note when none is written', async () => {
    const run = payrollRunRecord();
    const approved = vi.fn(() => ({ data: { approveHrPayrollRun: { ...run, status: 'APPROVED', revision: 8 } } }));
    renderRun(run, [approveRunMock({ id: 'run1', expected_revision: 7, note: null }, approved)]);
    fireEvent.click(await screen.findByTestId('hr-run-approve'));
    fireEvent.click(await screen.findByTestId('hr-run-approve-dialog-form-submit'));
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
  });

  it('shows the server’s reason when approval is refused, and keeps the run a draft with the dialog open', async () => {
    const message = 'Fix or hold these salaries first: Meera Nair (No bank account)';
    renderRun(payrollRunRecord(), [approveRunMock({ id: 'run1', expected_revision: 7, note: null }, refusal(message, 'BAD_REQUEST'))]);
    fireEvent.click(await screen.findByTestId('hr-run-approve'));
    fireEvent.click(await screen.findByTestId('hr-run-approve-dialog-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    expect(screen.getByTestId('hr-run-status')).toHaveTextContent('Draft');
    expect(screen.getByTestId('hr-run-approve-dialog-form')).toBeInTheDocument();
  });

  it('recomputes with the revision on screen', async () => {
    const run = payrollRunRecord({ needs_recompute: true });
    const recomputed = vi.fn(() => ({ data: { recomputeHrPayrollRun: { ...run, needs_recompute: false, revision: 8 } } }));
    renderRun(run, [recomputeRunMock({ id: 'run1', expected_revision: 7 }, recomputed)]);
    fireEvent.click(await screen.findByTestId('hr-run-recompute'));
    await waitFor(() => expect(recomputed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('hr-run-needs-recompute')).not.toBeInTheDocument());
    expect(screen.getByTestId('hr-run-approve')).toBeEnabled();
  });

  it('says someone else changed the run when a recompute loses the race, and keeps the warning', async () => {
    const message = 'Someone else changed this payroll. Reload it and try again.';
    renderRun(payrollRunRecord({ needs_recompute: true }), [recomputeRunMock({ id: 'run1', expected_revision: 7 }, refusal(message, 'CONFLICT'))]);
    fireEvent.click(await screen.findByTestId('hr-run-recompute'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    expect(screen.getByTestId('hr-run-needs-recompute')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('hr-run-recompute')).toBeEnabled());
  });

  it('sends an approved run back only with a note saying what to change', async () => {
    const run = payrollRunRecord({ status: 'APPROVED', approved: payrollStep({ note: 'Looks right' }) });
    const returned = vi.fn(() => ({ data: { returnHrPayrollRun: { ...run, status: 'DRAFT', returned: payrollStep({ note: 'Add the bonus' }) } } }));
    renderRun(run, [returnRunMock({ id: 'run1', note: 'Add the bonus' }, returned)]);
    expect(await screen.findByTestId('hr-run-step-approved')).toHaveTextContent('Looks right');
    expect(screen.queryByTestId('hr-run-approve')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-run-send-back'));
    fireEvent.click(await screen.findByTestId('hr-run-send-back-dialog-form-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(returned).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('hr-run-send-back-dialog-form-note'), { target: { value: 'Add the bonus' } });
    fireEvent.click(screen.getByTestId('hr-run-send-back-dialog-form-submit'));
    await waitFor(() => expect(returned).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('hr-run-step-returned')).toHaveTextContent('Add the bonus');
  });

  it('keeps a released run read-only and shows how its salaries stand with the bank', async () => {
    const run = payrollRunRecord({
      status: 'RELEASED',
      pay_on: '2026-12-01',
      computed_at: null,
      approved: payrollStep(),
      released: payrollStep({ by: 'Ravi Menon', at: null, note: 'Paying on the 1st' }),
      payout_summary: { __typename: 'HrPayrollPayoutSummary', paid: 9, processing: 1, failed: 1, waiting: 0, held: 1 } as PayrollRunDetail['payout_summary'],
    });
    renderRun(run);
    expect(await screen.findByTestId('hr-run-read-only')).toHaveTextContent('Finance has released this payroll');
    for (const id of ['hr-run-recompute', 'hr-run-approve', 'hr-run-delete', 'hr-run-send-back', 'hr-run-payable']) expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    expect(screen.getByTestId('hr-run-step-released')).toHaveTextContent('Released by Finance: Ravi Menon');
    expect(screen.getByTestId('hr-run-step-released')).toHaveTextContent('Paying on the 1st');
    expect(screen.getByTestId('hr-run-payouts')).toHaveTextContent('9 paid');
    expect(screen.getByTestId('hr-run-payouts')).toHaveTextContent('1 failed');
  });

  it('says when nothing has happened to the run yet, and when its history cannot be loaded', async () => {
    const { unmount } = renderRun(payrollRunRecord(), [], payrollHistoryMock('run1', []));
    expect(await screen.findByText('Nothing has happened to this run yet.')).toBeInTheDocument();
    unmount();
    renderRun(payrollRunRecord(), [], null);
    expect(await screen.findByText('This could not be loaded. Try again.')).toBeInTheDocument();
  });

  it('says so when the run cannot be loaded', async () => {
    renderWithProviders(<></>, {
      initialEntries: ['/payroll/missing'],
      mocks: [],
      routes: <Route path="/payroll/:runId" element={<ConfirmProvider><PayrollRunPage /></ConfirmProvider>} />,
    });
    expect(await screen.findByText('This payroll run could not be loaded.')).toBeInTheDocument();
  });
});
