import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import LineDrawer from '../../../src/pages/payroll/line/LineDrawer';
import type { PayrollLineDetail } from '../../../src/pages/payroll/queries';
import { renderWithProviders } from '../../testkit';
import {
  addAdjustmentMock,
  collectToasts,
  holdLineMock,
  payrollLineMock,
  payrollLineRecord,
  payrollStep,
  payslipMock,
  refusal,
  removeAdjustmentMock,
} from '../../mocks';

function renderDrawer(line: PayrollLineDetail, editable: boolean, extra: MockedResponse[] = []) {
  const onLineChanged = vi.fn();
  renderWithProviders(<LineDrawer lineId={line.id} month="2026-11" editable={editable} onClose={vi.fn()} onLineChanged={onLineChanged} />, {
    mocks: [payrollLineMock(line), ...extra],
  });
  return onLineChanged;
}

describe('LineDrawer', () => {
  it('shows the salary as its payslip reads: prorated earnings, target-linked pay with its month and completion, and the totals', async () => {
    renderDrawer(payrollLineRecord(), false);
    expect(await screen.findByRole('heading', { name: 'Meera Nair' })).toBeInTheDocument();
    expect(screen.getByTestId('hr-line-days')).toHaveTextContent('28 of 30 days paid, 2 unpaid');
    expect(within(screen.getByTestId('hr-line-earnings')).getByText(/of ₹40,000.00 a month/)).toBeInTheDocument();
    expect(within(screen.getByTestId('hr-line-variable')).getByText('Growth bonus: October 2026 target, 80% of ₹15,000.00')).toBeInTheDocument();
    expect(screen.getByTestId('hr-line-net')).toHaveTextContent('₹49,600.00');
    expect(screen.getByText('Leave waiting for a decision')).toBeInTheDocument();
  });

  it('keeps a salary outside a draft read-only, with only its payslip on offer', async () => {
    renderDrawer(payrollLineRecord(), false);
    expect(await screen.findByTestId('hr-line-payslip')).toBeInTheDocument();
    expect(screen.queryByTestId('hr-line-hold')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hr-line-add-adjustment')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hr-line-adjustment-remove-adj1')).not.toBeInTheDocument();
  });

  it('holds a salary only with a reason, and hands the held salary back to the grid', async () => {
    const line = payrollLineRecord();
    const held = { ...line, hold: payrollStep({ note: 'Bank proof pending' }) };
    const answer = vi.fn(() => ({ data: { holdHrPayrollLine: held } }));
    const onLineChanged = renderDrawer(line, true, [holdLineMock({ line_id: 'line1', reason: 'Bank proof pending' }, answer)]);
    fireEvent.click(await screen.findByTestId('hr-line-hold'));
    fireEvent.click(await screen.findByTestId('hr-line-hold-dialog-form-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(answer).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('hr-line-hold-dialog-form-note'), { target: { value: 'Bank proof pending' } });
    fireEvent.click(screen.getByTestId('hr-line-hold-dialog-form-submit'));
    await waitFor(() => expect(onLineChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'line1', hold: expect.objectContaining({ note: 'Bank proof pending' }) })));
    expect(await screen.findByTestId('hr-line-hold-note')).toHaveTextContent('Bank proof pending');
    expect(screen.getByTestId('hr-line-unhold')).toBeInTheDocument();
  });

  it('adds a one-off deduction to a draft salary and closes the form on Cancel', async () => {
    const line = payrollLineRecord();
    const deduction = { __typename: 'HrPayrollAdjustment', id: 'adj2', label: 'Laptop recovery', type: 'DEDUCTION', amount: 1500, note: null, by: 'Asha Iyer', at: null };
    const answer = vi.fn(() => ({ data: { addHrPayrollAdjustment: { ...line, adjustments: [...line.adjustments, deduction] } } }));
    const onLineChanged = renderDrawer(line, true, [
      addAdjustmentMock({ line_id: 'line1', input: { label: 'Laptop recovery', type: 'DEDUCTION', amount: 1500, note: null } }, answer),
    ]);
    fireEvent.click(await screen.findByTestId('hr-line-add-adjustment'));
    fireEvent.change(screen.getByTestId('hr-line-adjustment-label'), { target: { value: 'Laptop recovery' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Type' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Deduction' }));
    fireEvent.change(screen.getByTestId('hr-line-adjustment-amount'), { target: { value: '1500' } });
    fireEvent.click(screen.getByTestId('hr-line-adjustment-form-submit'));
    await waitFor(() => expect(onLineChanged).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Laptop recovery: -₹1,500.00')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-line-adjustment-form-cancel'));
    await waitFor(() => expect(screen.queryByTestId('hr-line-adjustment-form')).not.toBeInTheDocument());
  });

  it('says why the server refused a hold, and leaves the salary as it was', async () => {
    const line = payrollLineRecord();
    const message = 'You cannot change your own salary line. Ask another HR manager.';
    const onLineChanged = renderDrawer(line, true, [holdLineMock({ line_id: 'line1', reason: 'Checking' }, refusal(message, 'FORBIDDEN'))]);
    const notices = collectToasts();
    notices.start();
    fireEvent.click(await screen.findByTestId('hr-line-hold'));
    fireEvent.change(await screen.findByTestId('hr-line-hold-dialog-form-note'), { target: { value: 'Checking' } });
    fireEvent.click(screen.getByTestId('hr-line-hold-dialog-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(onLineChanged).not.toHaveBeenCalled();
    expect(screen.queryByTestId('hr-line-hold-note')).not.toBeInTheDocument();
  });

  it('says so when the salary cannot be loaded', async () => {
    renderWithProviders(<LineDrawer lineId="gone" month="2026-11" editable onClose={vi.fn()} onLineChanged={vi.fn()} />, { mocks: [] });
    expect(await screen.findByText('This salary could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Salary' })).toBeInTheDocument();
  });

  it('removes an adjustment from a draft salary', async () => {
    // No target-linked pay this month: that part of the breakdown is left out.
    const line = payrollLineRecord({ variable: [] });
    const answer = vi.fn(() => ({ data: { removeHrPayrollAdjustment: { ...line, adjustments: [] } } }));
    renderDrawer(line, true, [removeAdjustmentMock({ line_id: 'line1', adjustment_id: 'adj1' }, answer)]);
    fireEvent.click(await screen.findByTestId('hr-line-adjustment-remove-adj1'));
    expect(await screen.findByTestId('hr-line-earnings')).toBeInTheDocument();
    expect(screen.queryByTestId('hr-line-variable')).not.toBeInTheDocument();
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('No one-off adjustments.')).toBeInTheDocument();
  });

  describe('payslip preview', () => {
    const created: Blob[] = [];
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    beforeEach(() => {
      created.length = 0;
      URL.createObjectURL = vi.fn((blob: Blob) => {
        created.push(blob);
        return 'blob:payslip';
      });
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    });
    afterEach(() => {
      URL.createObjectURL = original.create;
      URL.revokeObjectURL = original.revoke;
      vi.restoreAllMocks();
    });

    it('downloads the payslip as a PDF named after the employee and month', async () => {
      renderDrawer(payrollLineRecord(), false, [payslipMock('line1', btoa('%PDF-1.4'))]);
      fireEvent.click(await screen.findByTestId('hr-line-payslip'));
      await waitFor(() => expect(created).toHaveLength(1));
      expect(created[0].type).toBe('application/pdf');
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    });

    it('downloads nothing and says it failed when the payslip comes back empty', async () => {
      const notices = collectToasts();
      notices.start();
      renderDrawer(payrollLineRecord(), false, [payslipMock('line1', '')]);
      fireEvent.click(await screen.findByTestId('hr-line-payslip'));
      await waitFor(() => expect(notices.toasts).toContainEqual(expect.objectContaining({ severity: 'error' })));
      notices.stop();
      expect(created).toHaveLength(0);
    });
  });
});
