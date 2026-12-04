import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import LeavePage from '../../../src/pages/leave/LeavePage';
import { renderWithProviders } from '../../testkit';
import {
  casualLeaveType,
  collectToasts,
  holidaysMock,
  leaveRequestsTableMock,
  leaveSettingsAnswer,
  leaveSettingsMock,
  leaveTypesMock,
  refusal,
  removeHolidayMock,
  saveHolidayMock,
  saveLeaveTypeMock,
  updateLeaveSettingsMock,
} from '../../mocks';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../mocks/table-stub')).StubTable,
}));
vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../mocks/picker-stub')).PickerStub,
}));

const THIS_YEAR = new Date().getFullYear();
const DIWALI = { id: 'h2', date: '2026-11-08', name: 'Diwali' };
const REPUBLIC_DAY = { id: 'h1', date: '2026-01-26', name: 'Republic Day' };

function renderLeave(search: string, mocks: MockedResponse[]) {
  return renderWithProviders(<></>, {
    initialEntries: [`/leave${search}`],
    mocks,
    routes: <Route path="/leave" element={<ConfirmProvider><LeavePage /></ConfirmProvider>} />,
  });
}

describe('LeavePage', () => {
  it('opens on the requests and switches to another tab through the URL', async () => {
    renderLeave('', [leaveRequestsTableMock([]), leaveTypesMock([casualLeaveType()])]);
    expect(await screen.findByRole('tab', { name: 'Requests', selected: true })).toBeInTheDocument();
    expect(await screen.findByText('No leave has been asked for yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Leave types' }));
    expect(await screen.findByRole('row', { name: /Casual leave/ })).toBeInTheDocument();
  });

  it('lists every leave type, retired ones too, with what each allows', async () => {
    renderLeave('?selectedtab=types', [leaveTypesMock([casualLeaveType(), casualLeaveType({ id: 'lt2', name: 'Old leave', code: 'OL', paid: false, active: false, allow_half_day: false })])]);
    const retired = await screen.findByRole('row', { name: /Old leave/ });
    expect(within(retired).getByText('Retired')).toBeInTheDocument();
    expect(within(retired).getAllByText('No')).toHaveLength(2);
    expect(within(screen.getByRole('row', { name: /Casual leave/ })).getByText('A twelfth each month')).toBeInTheDocument();
  });

  it('finds a leave type by its name or code', async () => {
    renderLeave('?selectedtab=types', [leaveTypesMock([casualLeaveType(), casualLeaveType({ id: 'lt2', name: 'Sick leave', code: 'SL' })])]);
    await screen.findByRole('row', { name: /Sick leave/ });
    fireEvent.change(screen.getByLabelText('Search rows'), { target: { value: 'sl' } });
    await waitFor(() => expect(screen.queryByRole('row', { name: /Casual leave/ })).not.toBeInTheDocument());
    expect(screen.getByRole('row', { name: /Sick leave/ })).toBeInTheDocument();
  });

  it('adds a leave type', async () => {
    const saved = vi.fn(() => ({ data: { saveHrLeaveType: casualLeaveType({ id: 'lt3', name: 'Sick leave', code: 'SL' }) } }));
    const input = { name: 'Sick leave', code: 'SL', paid: true, annual_quota: 12, accrual: 'YEARLY', carry_forward_max: 0, allow_half_day: true, active: true } as const;
    renderLeave('?selectedtab=types', [leaveTypesMock([casualLeaveType()]), saveLeaveTypeMock({ id: null, input }, saved)]);
    fireEvent.click(await screen.findByTestId('hr-leave-type-add'));
    expect(screen.getByRole('dialog', { name: 'Add a leave type' })).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hr-leave-type-name'), { target: { value: 'Sick leave' } });
    fireEvent.change(screen.getByTestId('hr-leave-type-code'), { target: { value: 'sl' } });
    fireEvent.click(screen.getByTestId('hr-leave-type-form-submit'));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('changes a leave type from its row', async () => {
    const type = casualLeaveType();
    const saved = vi.fn(() => ({ data: { saveHrLeaveType: { ...type, annual_quota: 15 } } }));
    const input = { name: 'Casual leave', code: 'CL', paid: true, annual_quota: 15, accrual: 'MONTHLY', carry_forward_max: 0, allow_half_day: true, active: true } as const;
    renderLeave('?selectedtab=types', [leaveTypesMock([type]), saveLeaveTypeMock({ id: 'lt1', input }, saved)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Change Casual leave' }));
    expect(screen.getByTestId('hr-leave-type-name')).toHaveValue('Casual leave');
    fireEvent.change(screen.getByTestId('hr-leave-type-quota'), { target: { value: '15' } });
    fireEvent.click(screen.getByTestId('hr-leave-type-form-submit'));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  });

  it('lists a year’s holidays earliest first and moves to the year before', async () => {
    renderLeave('?selectedtab=holidays&year=2026', [holidaysMock(2026, [DIWALI, REPUBLIC_DAY]), holidaysMock(2025, [])]);
    await screen.findByRole('row', { name: /Diwali/ });
    const names = screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[1].textContent);
    expect(names).toEqual(['Republic Day', 'Diwali']);
    fireEvent.click(screen.getByTestId('hr-holidays-year-prev'));
    expect(await screen.findByText('No holidays in 2025 yet.')).toBeInTheDocument();
    expect(screen.getByTestId('hr-holidays-year-value')).toHaveTextContent('2025');
  });

  it('finds a holiday by its name', async () => {
    renderLeave('?selectedtab=holidays&year=2026', [holidaysMock(2026, [DIWALI, REPUBLIC_DAY])]);
    await screen.findByRole('row', { name: /Diwali/ });
    fireEvent.change(screen.getByLabelText('Search rows'), { target: { value: 'republic' } });
    await waitFor(() => expect(screen.queryByRole('row', { name: /Diwali/ })).not.toBeInTheDocument());
    expect(screen.getByRole('row', { name: /Republic Day/ })).toBeInTheDocument();
  });

  it('shows this year when the URL names none it can read', async () => {
    renderLeave('?selectedtab=holidays&year=soon', [holidaysMock(THIS_YEAR, [])]);
    expect(await screen.findByText(`No holidays in ${THIS_YEAR} yet.`)).toBeInTheDocument();
  });

  it('adds a holiday and renames one from its row', async () => {
    const added = vi.fn(() => ({ data: { saveHrHoliday: { __typename: 'HrHoliday', id: 'h3', date: '2026-12-25', name: 'Christmas' } } }));
    const renamed = vi.fn(() => ({ data: { saveHrHoliday: { __typename: 'HrHoliday', ...DIWALI, name: 'Deepavali' } } }));
    renderLeave('?selectedtab=holidays&year=2026', [
      holidaysMock(2026, [DIWALI]),
      saveHolidayMock({ id: null, input: { date: '2026-12-25', name: 'Christmas' } }, added),
      saveHolidayMock({ id: 'h2', input: { date: '2026-11-08', name: 'Deepavali' } }, renamed),
    ]);
    fireEvent.click(await screen.findByTestId('hr-holiday-add'));
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-25' } });
    fireEvent.change(screen.getByTestId('hr-holiday-name'), { target: { value: 'Christmas' } });
    fireEvent.click(screen.getByTestId('hr-holiday-form-submit'));
    await waitFor(() => expect(added).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByTestId('hr-holiday-name'), { target: { value: 'Deepavali' } });
    fireEvent.click(screen.getByTestId('hr-holiday-form-submit'));
    await waitFor(() => expect(renamed).toHaveBeenCalledTimes(1));
  });

  it('removes a holiday only once HR confirms', async () => {
    const removed = vi.fn(() => ({ data: { removeHrHoliday: true } }));
    renderLeave('?selectedtab=holidays&year=2026', [holidaysMock(2026, [DIWALI]), removeHolidayMock('h2', removed)]);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    const confirm = await screen.findByRole('dialog', { name: 'Remove this holiday?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(removed).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Remove this holiday?' })).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removed).toHaveBeenCalledTimes(1));
  });

  it('keeps the leave type dialog open when the server refuses it, and closes it on Cancel or Escape', async () => {
    const input = { name: 'Casual', code: 'CL', paid: true, annual_quota: 12, accrual: 'YEARLY', carry_forward_max: 0, allow_half_day: true, active: true } as const;
    const message = 'The code CL is already used by Casual leave';
    renderLeave('?selectedtab=types', [leaveTypesMock([casualLeaveType()]), saveLeaveTypeMock({ id: null, input }, refusal(message, 'BAD_USER_INPUT'))]);
    const notices = collectToasts();
    notices.start();
    fireEvent.click(await screen.findByTestId('hr-leave-type-add'));
    fireEvent.change(screen.getByTestId('hr-leave-type-name'), { target: { value: 'Casual' } });
    fireEvent.change(screen.getByTestId('hr-leave-type-code'), { target: { value: 'CL' } });
    fireEvent.click(screen.getByTestId('hr-leave-type-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(screen.getByRole('dialog', { name: 'Add a leave type' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('hr-leave-type-form-cancel')).toBeEnabled());
    fireEvent.click(screen.getByTestId('hr-leave-type-form-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'Change Casual leave' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Change Casual leave' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the holiday dialog open when the date is taken, closes it on Cancel or Escape, and steps forward a year', async () => {
    const message = 'There is already a holiday on 2026-11-08';
    renderLeave('?selectedtab=holidays&year=2026', [
      holidaysMock(2026, [DIWALI]),
      holidaysMock(2027, []),
      saveHolidayMock({ id: null, input: { date: '2026-11-08', name: 'Deepavali' } }, refusal(message, 'BAD_USER_INPUT')),
    ]);
    const notices = collectToasts();
    notices.start();
    fireEvent.click(await screen.findByTestId('hr-holiday-add'));
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-08' } });
    fireEvent.change(screen.getByTestId('hr-holiday-name'), { target: { value: 'Deepavali' } });
    fireEvent.click(screen.getByTestId('hr-holiday-form-submit'));
    await waitFor(() => expect(notices.toasts).toContainEqual({ message, severity: 'error' }));
    notices.stop();
    expect(screen.getByRole('dialog', { name: 'Add a holiday' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('hr-holiday-form-cancel')).toBeEnabled());
    fireEvent.click(screen.getByTestId('hr-holiday-form-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Change the holiday' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByTestId('hr-holidays-year-next'));
    expect(await screen.findByText('No holidays in 2027 yet.')).toBeInTheDocument();
  });

  it('says so when the leave settings cannot be loaded', async () => {
    renderLeave('?selectedtab=settings', []);
    expect(await screen.findByText('This could not be loaded. Try again.')).toBeInTheDocument();
  });

  it('saves the leave settings', async () => {
    const saved = vi.fn(() => leaveSettingsAnswer({ weekly_off_days: [0, 6] }));
    renderLeave('?selectedtab=settings', [leaveSettingsMock(), updateLeaveSettingsMock({ weekly_off_days: [0, 6], leave_year_start_month: 4, backdate_days: 7 }, saved)]);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Saturday' }));
    fireEvent.click(screen.getByTestId('hr-leave-settings-form-save'));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  });
});
