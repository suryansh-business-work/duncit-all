import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import { formatDay } from '@duncit/app-settings';
import EmployeeProfilePage from '../../../src/pages/employees/profile/EmployeeProfilePage';
import { CANCEL_HR_EXIT, HR_EMPLOYEE_BANK_DETAILS, HR_MANAGER_OPTIONS, RESTORE_HR_ACCESS, type HrProfile } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { collectToasts, employeeRecord, historyMock, profileMock, profileRecord, settingsMock, targetsMock } from '../../mocks';

const managers: MockedResponse = { request: { query: HR_MANAGER_OPTIONS, variables: () => true }, result: { data: { hrManagerOptions: [] } }, maxUsageCount: Number.POSITIVE_INFINITY };
const exit = { exit_type: 'RESIGNATION' as const, resignation_date: null, last_working_day: '2027-01-31', reason: null, eligible_for_rehire: true, recorded_by: { user_id: 'u', name: 'Asha' }, recorded_at: '2026-11-01T00:00:00Z' };

function renderProfile(profile: HrProfile, extra: MockedResponse[] = [], path = `/employees/${profile.employee.id}`) {
  return renderWithProviders(<></>, {
    initialEntries: [path],
    mocks: [profileMock(profile), settingsMock(), historyMock(profile.employee.id), targetsMock(profile.employee.id), managers, ...extra],
    routes: (
      <Route
        path="/employees/:id"
        element={
          <ConfirmProvider>
            <EmployeeProfilePage />
          </ConfirmProvider>
        }
      />
    ),
  });
}

const choose = async (action: string) => {
  fireEvent.click(await screen.findByTestId('hr-profile-actions'));
  fireEvent.click(screen.getByTestId(`hr-profile-action-${action}`));
};

describe('EmployeeProfilePage actions', () => {
  const toasts = collectToasts();
  beforeEach(toasts.start);
  afterEach(() => {
    toasts.stop();
    toasts.toasts.length = 0;
  });

  it.each([
    ['job', 'Change job'],
    ['pay', 'Revise pay'],
    ['bank', 'Edit bank details'],
    ['exit', 'Record exit'],
  ])('opens the %s dialog from the actions menu', async (action, title) => {
    renderProfile(profileRecord());
    await choose(action);
    expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
  });

  it('opens the rehire dialog for a leaver', async () => {
    renderProfile(profileRecord({ employee: employeeRecord({ status: 'EXITED', exit: { ...exit, last_working_day: '2026-06-30' } }) }));
    await choose('rehire');
    expect(await screen.findByRole('dialog', { name: 'Rehire' })).toBeInTheDocument();
  });

  it('closes the actions menu on Escape without opening anything', async () => {
    renderProfile(profileRecord());
    fireEvent.click(await screen.findByTestId('hr-profile-actions'));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cancels an exit in its notice period once HR confirms, against the revision on screen', async () => {
    const employee = employeeRecord({ status: 'ON_NOTICE', exit });
    const cancel = { request: { query: CANCEL_HR_EXIT, variables: { id: 'e1', expectedRevision: 3 } }, result: { data: { cancelHrEmployeeExit: employeeRecord() } } };
    renderProfile(profileRecord({ employee }), [cancel]);
    await choose('cancelExit');
    expect(await screen.findByText(`Keep Meera Nair? Their exit on ${formatDay('2027-01-31')} is cancelled.`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel exit' }));
    await waitFor(() => expect(toasts.toasts).toContainEqual({ message: 'Exit cancelled', severity: 'success' }));
  });

  it('keeps the exit when HR backs out of the confirmation', async () => {
    renderProfile(profileRecord({ employee: employeeRecord({ status: 'ON_NOTICE', exit }) }));
    await choose('cancelExit');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(toasts.toasts).toEqual([]);
  });

  it('asks nothing when a record on notice carries no exit to cancel', async () => {
    renderProfile(profileRecord({ employee: employeeRecord({ status: 'ON_NOTICE', exit: null }) }));
    await choose('cancelExit');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('restores Employee console access from the warning', async () => {
    const restore = { request: { query: RESTORE_HR_ACCESS, variables: { id: 'e1' } }, result: { data: { restoreHrEmployeeAccess: employeeRecord() } } };
    renderProfile(profileRecord({ has_employee_access: false }), [restore]);
    fireEvent.click(await screen.findByTestId('hr-restore-access'));
    await waitFor(() => expect(toasts.toasts).toContainEqual({ message: 'Employee access restored', severity: 'success' }));
  });

  it('shows no access warning on a leaver, who is meant to have lost it', async () => {
    renderProfile(profileRecord({ has_employee_access: false, employee: employeeRecord({ status: 'EXITED', exit }) }));
    await screen.findByRole('heading', { name: 'Meera Nair' });
    expect(screen.queryByTestId('hr-restore-access')).not.toBeInTheDocument();
  });
});

describe('EmployeeProfilePage tabs', () => {
  it('opens the job tab the URL names', async () => {
    renderProfile(profileRecord(), [], '/employees/e1?selectedtab=job');
    expect(await screen.findByText('Community Manager')).toBeInTheDocument();
    expect(screen.getByText('EMP-0001')).toBeInTheDocument();
  });

  it('opens the bank tab the URL names', async () => {
    const bankDetails = { request: { query: HR_EMPLOYEE_BANK_DETAILS, variables: { id: 'e1' } }, result: { data: { hrEmployeeBankDetails: null } } };
    renderProfile(profileRecord(), [bankDetails], '/employees/e1?selectedtab=bank');
    expect(await screen.findByText('No bank details recorded.')).toBeInTheDocument();
  });

  it('opens the targets tab the URL names', async () => {
    renderProfile(profileRecord(), [], '/employees/e1?selectedtab=targets');
    expect(await screen.findByText('No monthly targets yet.')).toBeInTheDocument();
    expect(screen.getByTestId('hr-open-targets')).toHaveAttribute('href', 'https://targets.duncit.com/employee-targets');
  });
});
