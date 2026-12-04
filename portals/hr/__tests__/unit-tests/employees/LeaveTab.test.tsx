import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import EmployeeProfilePage from '../../../src/pages/employees/profile/EmployeeProfilePage';
import LeaveTab from '../../../src/pages/employees/profile/tabs/LeaveTab';
import { renderWithProviders } from '../../testkit';
import { adjustLeaveMock, collectToasts, leaveBalancesMock, profileMock, profileRecord, refusal, settingsMock } from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));

describe('LeaveTab', () => {
  it('shows each leave type’s figures for the current leave year, and no balance for unpaid leave', async () => {
    renderWithProviders(<LeaveTab employeeId="e1" />, { mocks: [leaveBalancesMock('e1')] });
    const casual = await screen.findByRole('row', { name: /Casual leave/ });
    expect(within(casual).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['Casual leave', '12', '2', '1', '4', '1.5', '9.5']);
    const unpaid = screen.getByRole('row', { name: /Unpaid leave/ });
    expect(within(unpaid).getAllByRole('cell').at(-1)).toHaveTextContent('Unpaid');
    expect(screen.getByTestId('hr-leave-year-value')).toHaveTextContent('2026');
    const adjustments = screen.getByTestId('hr-leave-adjustments');
    expect(within(adjustments).getByText('1 day of Casual leave added')).toBeInTheDocument();
    expect(within(adjustments).getByText('0.5 days of Casual leave taken away')).toBeInTheDocument();
    expect(within(adjustments).getByText('Counted twice (Ravi Menon)')).toBeInTheDocument();
  });

  it('adjusts a paid balance for the year shown, offering only paid types', async () => {
    const adjusted = vi.fn(() => ({ data: { adjustHrLeaveBalance: true } }));
    renderWithProviders(<LeaveTab employeeId="e1" />, {
      mocks: [leaveBalancesMock('e1'), adjustLeaveMock({ employee_id: 'e1', leave_type_id: 'lt1', leave_year: 2026, days: 2, note: 'Worked two Saturdays' }, adjusted)],
    });
    fireEvent.click(await screen.findByTestId('hr-leave-adjust-open'));
    fireEvent.change(await screen.findByTestId('hr-leave-adjust-days'), { target: { value: '2' } });
    fireEvent.change(screen.getByTestId('hr-leave-adjust-note'), { target: { value: 'Worked two Saturdays' } });
    fireEvent.click(screen.getByTestId('hr-leave-adjust-form-submit'));
    await waitFor(() => expect(adjusted).toHaveBeenCalledTimes(1));
  });

  it('keeps the dialog open when the server refuses adjusting your own balance, and closes it on Cancel or Escape', async () => {
    const message = 'You cannot adjust your own leave balance';
    const notices = collectToasts();
    notices.start();
    renderWithProviders(<LeaveTab employeeId="e1" />, {
      mocks: [leaveBalancesMock('e1'), adjustLeaveMock({ employee_id: 'e1', leave_type_id: 'lt1', leave_year: 2026, days: 1, note: 'Top up' }, refusal(message, 'FORBIDDEN'))],
    });
    fireEvent.click(await screen.findByTestId('hr-leave-adjust-open'));
    fireEvent.change(await screen.findByTestId('hr-leave-adjust-note'), { target: { value: 'Top up' } });
    fireEvent.click(screen.getByTestId('hr-leave-adjust-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(screen.getByRole('dialog', { name: 'Adjust a leave balance for 2026' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('hr-leave-adjust-form-cancel')).toBeEnabled());
    fireEvent.click(screen.getByTestId('hr-leave-adjust-form-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByTestId('hr-leave-adjust-open'));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Adjust a leave balance for 2026' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('finds a balance by its leave type name', async () => {
    renderWithProviders(<LeaveTab employeeId="e1" />, { mocks: [leaveBalancesMock('e1')] });
    await screen.findByRole('row', { name: /Casual leave/ });
    fireEvent.change(screen.getByLabelText('Search rows'), { target: { value: 'unpaid' } });
    await waitFor(() => expect(screen.queryByRole('row', { name: /Casual leave/ })).not.toBeInTheDocument());
    expect(screen.getByRole('row', { name: /Unpaid leave/ })).toBeInTheDocument();
  });

  it('moves to the previous leave year', async () => {
    renderWithProviders(<LeaveTab employeeId="e1" />, { mocks: [leaveBalancesMock('e1'), leaveBalancesMock('e1', 2025)] });
    fireEvent.click(await screen.findByTestId('hr-leave-year-prev'));
    await waitFor(() => expect(screen.getByTestId('hr-leave-year-value')).toHaveTextContent('2025'));
    expect(await screen.findByText('No adjustments this year.')).toBeInTheDocument();
  });

  it('says so when the balances cannot be loaded', async () => {
    renderWithProviders(<LeaveTab employeeId="e1" />, { mocks: [] });
    expect(await screen.findByText('This could not be loaded. Try again.')).toBeInTheDocument();
    expect(screen.getByTestId('hr-leave-adjust-open')).toBeDisabled();
  });
});

describe('EmployeeProfilePage Leave tab', () => {
  it('opens the leave balances when the URL names the tab', async () => {
    const profile = profileRecord();
    renderWithProviders(<></>, {
      initialEntries: ['/employees/e1?selectedtab=leave'],
      mocks: [profileMock(profile), settingsMock(), leaveBalancesMock('e1')],
      routes: <Route path="/employees/:id" element={<ConfirmProvider><EmployeeProfilePage /></ConfirmProvider>} />,
    });
    expect(await screen.findByRole('tab', { name: 'Leave', selected: true })).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /Casual leave/ })).toBeInTheDocument();
  });
});
