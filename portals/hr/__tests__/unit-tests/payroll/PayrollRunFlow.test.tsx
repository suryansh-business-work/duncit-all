import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import PayrollRunPage from '../../../src/pages/payroll/run/PayrollRunPage';
import type { PayrollLineDetail, PayrollRunDetail } from '../../../src/pages/payroll/queries';
import { renderWithProviders } from '../../testkit';
import {
  collectToasts,
  deleteRunMock,
  refusal,
  payrollHistoryMock,
  payrollLineMock,
  payrollLineRecord,
  payrollLinesTableMock,
  payrollRunMock,
  payrollRunRecord,
  payrollStep,
  recomputeRunMock,
  unholdLineMock,
} from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

function renderRun(run: PayrollRunDetail, extra: MockedResponse[]) {
  return renderWithProviders(<></>, {
    initialEntries: [`/payroll/${run.id}`],
    mocks: [payrollRunMock(run), payrollHistoryMock(run.id), ...extra],
    routes: (
      <>
        <Route path="/payroll" element={<div>RUNS LIST</div>} />
        <Route path="/payroll/:runId" element={<ConfirmProvider><PayrollRunPage /></ConfirmProvider>} />
      </>
    ),
  });
}

describe('PayrollRunPage with its salaries', () => {
  it('lists each salary with its days, pay and issues, and opens its breakdown beside the run', async () => {
    const line = payrollLineRecord({ issues: ['NO_BANK', 'PENDING_LEAVE'], payout: null });
    renderRun(payrollRunRecord(), [payrollLinesTableMock('run1', [line]), payrollLineMock(line)]);
    const row = await screen.findByRole('row', { name: /Meera Nair/ });
    expect(within(row).getByText('No bank account')).toBeInTheDocument();
    expect(within(row).getByText('₹49,600.00')).toBeInTheDocument();
    expect(within(row).getByText('Growth')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'open line1' }));
    const drawer = await screen.findByRole('dialog', { name: 'Meera Nair' });
    expect(await within(drawer).findByTestId('hr-line-net')).toHaveTextContent('₹49,600.00');
    fireEvent.click(within(drawer).getByTestId('hr-line-drawer-close'));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Meera Nair' })).not.toBeInTheDocument());
  });

  it('releases a hold from the drawer and repaints that salary’s row', async () => {
    const held = payrollLineRecord({ hold: payrollStep({ note: 'Bank proof pending' }), issues: [] });
    const released = vi.fn(() => ({ data: { unholdHrPayrollLine: { ...held, hold: null } } }));
    renderRun(payrollRunRecord(), [payrollLinesTableMock('run1', [held]), payrollLineMock(held), unholdLineMock('line1', released)]);
    const row = await screen.findByRole('row', { name: /Meera Nair/ });
    expect(within(row).getByText('On hold')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'open line1' }));
    fireEvent.click(await screen.findByTestId('hr-line-unhold'));
    await waitFor(() => expect(released).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(screen.getByRole('row', { name: /Meera Nair/, hidden: true })).queryByText('On hold')).not.toBeInTheDocument());
  });

  it('shows a paid salary’s payout status', async () => {
    const payout = { __typename: 'HrPayrollPayout', status: 'PAID', utr: 'UTR123', failure_reason: null } as PayrollLineDetail['payout'];
    const paid = payrollLineRecord({ issues: [], payout, department: null });
    renderRun(payrollRunRecord({ status: 'COMPLETED' }), [payrollLinesTableMock('run1', [paid])]);
    const row = await screen.findByRole('row', { name: /Meera Nair/ });
    expect(within(row).getByText('Paid')).toBeInTheDocument();
    expect(within(row).getByText('—')).toBeInTheDocument();
  });

  it('keeps the draft when the server refuses the delete, saying why', async () => {
    const notices = collectToasts();
    notices.start();
    const message = 'Only a draft payroll can be deleted';
    renderRun(payrollRunRecord(), [payrollLinesTableMock('run1', []), deleteRunMock('run1', refusal(message, 'BAD_REQUEST'))]);
    fireEvent.click(await screen.findByTestId('hr-run-delete'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this payroll?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(screen.queryByText('RUNS LIST')).not.toBeInTheDocument();
  });

  it('reloads the salaries after a recompute, since every line may have changed', async () => {
    const run = payrollRunRecord({ needs_recompute: true });
    const served = vi.fn();
    const recomputed = vi.fn(() => ({ data: { recomputeHrPayrollRun: { ...run, needs_recompute: false, revision: 8 } } }));
    renderRun(run, [payrollLinesTableMock('run1', [payrollLineRecord()], served), recomputeRunMock({ id: 'run1', expected_revision: 7 }, recomputed)]);
    await screen.findByRole('row', { name: /Meera Nair/ });
    expect(served).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('hr-run-recompute'));
    await waitFor(() => expect(recomputed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(served).toHaveBeenCalledTimes(2));
  });

  it('deletes a draft once HR confirms, and goes back to the runs list', async () => {
    const deleted = vi.fn(() => ({ data: { deleteHrPayrollRun: true } }));
    renderRun(payrollRunRecord(), [payrollLinesTableMock('run1', []), deleteRunMock('run1', deleted)]);
    fireEvent.click(await screen.findByTestId('hr-run-delete'));
    const confirm = await screen.findByRole('dialog', { name: 'Delete this payroll?' });
    expect(confirm).toHaveTextContent('November 2026');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleted).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('RUNS LIST')).toBeInTheDocument();
  });

  it('keeps the draft when HR does not confirm the delete', async () => {
    const deleted = vi.fn(() => ({ data: { deleteHrPayrollRun: true } }));
    renderRun(payrollRunRecord(), [payrollLinesTableMock('run1', []), deleteRunMock('run1', deleted)]);
    fireEvent.click(await screen.findByTestId('hr-run-delete'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this payroll?' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete this payroll?' })).not.toBeInTheDocument());
    expect(deleted).not.toHaveBeenCalled();
    expect(screen.queryByText('RUNS LIST')).not.toBeInTheDocument();
  });
});
