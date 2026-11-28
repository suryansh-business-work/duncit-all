import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route, useParams } from 'react-router';
import PayrollPage from '../../../src/pages/payroll/PayrollPage';
import { renderWithProviders } from '../../testkit';
import { createRunMock, payrollRunRecord, payrollRunsTableMock, payrollSettingsMock, payrollSettingsRecord, updatePayrollSettingsMock } from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));
vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../mocks/picker-stub')).PickerStub,
}));

/** Where opening or preparing a run lands. */
function RunProbe() {
  return <div>RUN PAGE {useParams().runId}</div>;
}

function renderPayroll(search: string, mocks: MockedResponse[]) {
  return renderWithProviders(<></>, {
    initialEntries: [`/payroll${search}`],
    mocks,
    routes: (
      <>
        <Route path="/payroll" element={<PayrollPage />} />
        <Route path="/payroll/:runId" element={<RunProbe />} />
      </>
    ),
  });
}

describe('PayrollPage', () => {
  it('lists the runs with their month, status, head count with holds, net pay and who prepared them, and opens one', async () => {
    renderPayroll('', [payrollRunsTableMock([payrollRunRecord(), payrollRunRecord({ id: 'run0', month: '2026-10', status: 'COMPLETED', source: 'SCHEDULER', totals: { ...payrollRunRecord().totals, held: 0 } })])]);
    const november = await screen.findByRole('row', { name: /November 2026/ });
    expect(within(november).getByText('Draft')).toBeInTheDocument();
    expect(within(november).getByText('12 (1 held)')).toBeInTheDocument();
    expect(within(november).getByText('₹5,50,000.00')).toBeInTheDocument();
    expect(within(november).getByText('Prepared by HR')).toBeInTheDocument();
    const october = screen.getByRole('row', { name: /October 2026/ });
    expect(within(october).getByText('Paid')).toBeInTheDocument();
    expect(within(october).getByText('12')).toBeInTheDocument();
    expect(within(october).getByText('Scheduler')).toBeInTheDocument();
    fireEvent.click(within(november).getByRole('button', { name: 'open run1' }));
    expect(await screen.findByText('RUN PAGE run1')).toBeInTheDocument();
  });

  it('prepares the month picked and opens the new run', async () => {
    const created = vi.fn(() => ({ data: { createHrPayrollRun: { __typename: 'HrPayrollRun', id: 'run9' } } }));
    renderPayroll('', [payrollRunsTableMock([]), createRunMock('2026-12', created)]);
    expect(await screen.findByText('No payroll has been prepared yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-payroll-prepare'));
    expect(screen.getByRole('dialog', { name: 'Prepare payroll' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-12' } });
    fireEvent.click(screen.getByTestId('hr-prepare-payroll-form-submit'));
    await waitFor(() => expect(created).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('RUN PAGE run9')).toBeInTheDocument();
  });

  it('stays on the list when the month already has a run', async () => {
    const refused: MockedResponse = { ...createRunMock('2026-12', () => ({})), result: { errors: [{ message: 'December 2026 already has a payroll run', extensions: { code: 'CONFLICT' } }] } };
    renderPayroll('', [payrollRunsTableMock([]), refused]);
    fireEvent.click(await screen.findByTestId('hr-payroll-prepare'));
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-12' } });
    fireEvent.click(screen.getByTestId('hr-prepare-payroll-form-submit'));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Prepare payroll' })).toBeInTheDocument());
    expect(screen.queryByText(/RUN PAGE/)).not.toBeInTheDocument();
  });

  it('closes the prepare dialog on Cancel and on Escape without preparing anything', async () => {
    const created = vi.fn();
    renderPayroll('', [payrollRunsTableMock([]), createRunMock('2026-12', created)]);
    fireEvent.click(await screen.findByTestId('hr-payroll-prepare'));
    fireEvent.click(screen.getByTestId('hr-prepare-payroll-form-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('hr-payroll-prepare'));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Prepare payroll' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(created).not.toHaveBeenCalled();
  });

  it('saves the payroll settings from the Settings tab', async () => {
    const saved = vi.fn(() => ({ data: { updateHrPayrollSettings: payrollSettingsRecord({ pay_day: 25 }) } }));
    renderPayroll('?selectedtab=settings', [
      payrollSettingsMock(),
      updatePayrollSettingsMock({ scheduler_enabled: false, pay_timing: 'SAME_MONTH', pay_day: 25, draft_lead_days: 3, payout_mode: 'NEFT' }, saved),
    ]);
    fireEvent.change(await screen.findByTestId('hr-payroll-settings-pay-day'), { target: { value: '25' } });
    fireEvent.click(screen.getByTestId('hr-payroll-settings-form-save'));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  });

  it('says so when the settings cannot be loaded', async () => {
    renderPayroll('?selectedtab=settings', []);
    expect(await screen.findByText('This could not be loaded. Try again.')).toBeInTheDocument();
  });
});
