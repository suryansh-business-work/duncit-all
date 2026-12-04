import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { ConfirmProvider } from '@duncit/dialogs';
import { formatDay } from '@duncit/app-settings';
import OverviewTab from '../../../src/pages/employees/profile/tabs/OverviewTab';
import PayTab from '../../../src/pages/employees/profile/tabs/PayTab';
import HistoryTab from '../../../src/pages/employees/profile/tabs/HistoryTab';
import { HR_EMPLOYEE_HISTORY } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { compensationRecord, employeeRecord, profileRecord } from '../../mocks';

describe('OverviewTab', () => {
  it('shows contact details, the emergency contact, the exit, direct reports and seats', () => {
    const base = employeeRecord();
    const personal = { ...base.personal, permanent_address: 'Kochi', emergency_contact: { name: 'Anil Nair', relation: 'Father', phone_extension: '+91', phone_number: '9000000001' } };
    const exit = { exit_type: 'RESIGNATION' as const, resignation_date: '2026-11-01', last_working_day: '2026-12-31', reason: 'Higher studies', eligible_for_rehire: true, recorded_by: { user_id: 'u', name: 'Asha' }, recorded_at: '2026-11-01T00:00:00Z' };
    const profile = profileRecord({
      employee: employeeRecord({ status: 'ON_NOTICE', personal, exit }),
      direct_reports: [{ id: 'e5', employee_code: 'EMP-0005', name: 'Kiran Das', job_title: 'Analyst' }, { id: 'e6', employee_code: 'EMP-0006', name: 'Lata', job_title: null }],
      seats: [{ structure_id: 's1', structure_name: 'Growth 2027', node_id: 'n1', title: 'Community Lead', department: 'Growth' }, { structure_id: 's2', structure_name: 'Ops', node_id: 'n2', title: 'Coordinator', department: null }],
    });
    renderWithProviders(<OverviewTab profile={profile} />);
    expect(screen.getByText('+91 9876543210')).toBeInTheDocument();
    expect(screen.getByText('Female')).toBeInTheDocument();
    expect(screen.getByText(formatDay('1995-06-15'))).toBeInTheDocument();
    expect(screen.getByText('Kochi')).toBeInTheDocument();
    expect(screen.getByText('Anil Nair')).toBeInTheDocument();
    expect(screen.getByText('Father')).toBeInTheDocument();
    expect(screen.getByText('+91 9000000001')).toBeInTheDocument();
    expect(screen.getByText('Resignation')).toBeInTheDocument();
    expect(screen.getByText(formatDay('2026-12-31'))).toBeInTheDocument();
    expect(screen.getByText(formatDay('2026-11-01'))).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('Higher studies')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kiran Das' })).toHaveAttribute('href', '/employees/e5');
    expect(screen.getByText('EMP-0005 · Analyst')).toBeInTheDocument();
    expect(screen.getByText('EMP-0006')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Growth 2027' })).toHaveAttribute('href', '/team-structure/s1');
    expect(screen.getByText('Community Lead · Growth')).toBeInTheDocument();
    expect(screen.getByText('Coordinator')).toBeInTheDocument();
  });

  it('shows a phone saved without a dial code as the bare number', () => {
    const base = employeeRecord();
    const personal = { ...base.personal, phone_extension: null, phone_number: '9000000002' };
    renderWithProviders(<OverviewTab profile={profileRecord({ employee: employeeRecord({ personal }) })} />);
    expect(screen.getByText('9000000002')).toBeInTheDocument();
  });

  it('says Not set or None for everything a sparse record leaves out', () => {
    const base = employeeRecord();
    const personal = { ...base.personal, gender: null, date_of_birth: null, personal_email: null, phone_number: null, current_address: null, emergency_contact: { name: 'Anil Nair', relation: null, phone_extension: '', phone_number: '9000000001' } };
    const exit = { exit_type: 'TERMINATION' as const, resignation_date: null, last_working_day: '2026-06-30', reason: null, eligible_for_rehire: false, recorded_by: { user_id: 'u', name: 'Asha' }, recorded_at: '2026-06-01T00:00:00Z' };
    renderWithProviders(<OverviewTab profile={profileRecord({ employee: employeeRecord({ account_email: null, status: 'EXITED', personal, exit }) })} />);
    // Sign-in and personal email, phone, gender, birth date, both addresses, relation, resignation date and exit reason.
    expect(screen.getAllByText('Not set')).toHaveLength(10);
    // An emergency number saved without a dial code shows as the bare number.
    expect(screen.getByText('9000000001')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText('No one reports to this person.')).toBeInTheDocument();
    expect(screen.getByText('Not placed on any team structure.')).toBeInTheDocument();
  });

  it('says there is no emergency contact and shows no exit section for a current employee', () => {
    renderWithProviders(<OverviewTab profile={profileRecord()} />);
    expect(screen.getByText('No emergency contact.')).toBeInTheDocument();
    expect(screen.queryByText('Exit')).not.toBeInTheDocument();
  });
});

const upcoming = compensationRecord({ id: 'up', effective_from: '2027-01-01', is_current: false, is_upcoming: true, reason: 'REVISION', note: 'Annual raise', components: [{ label: 'Bonus', type: 'EARNING', monthly_amount: 5000.5, target_linked: true }] });

function renderPay(onWithdraw = vi.fn().mockResolvedValue(true), revisions = [upcoming, compensationRecord()]) {
  renderWithProviders(
    <ConfirmProvider>
      <PayTab current={compensationRecord()} revisions={revisions} onWithdraw={onWithdraw} />
    </ConfirmProvider>,
  );
  return onWithdraw;
}

describe('PayTab', () => {
  it('withdraws an upcoming revision only after HR confirms it', async () => {
    const onWithdraw = renderPay();
    expect(screen.getByText('From ' + formatDay('2026-01-05'))).toBeInTheDocument();
    expect(screen.getByText('Annual raise')).toBeInTheDocument();
    expect(screen.getByText('₹5,000.50')).toBeInTheDocument();
    expect(screen.getAllByText('Target-linked').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('hr-pay-withdraw-up'));
    expect(await screen.findByText(`Withdraw the revision starting ${formatDay('2027-01-01')}? It has not taken effect yet.`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(onWithdraw).toHaveBeenCalledWith('up'));
    expect(screen.queryByTestId('hr-pay-withdraw-c1')).not.toBeInTheDocument();
  });

  it('withdraws nothing when HR backs out of the confirmation', async () => {
    const onWithdraw = renderPay();
    fireEvent.click(screen.getByTestId('hr-pay-withdraw-up'));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onWithdraw).not.toHaveBeenCalled();
  });

  it('says no pay is recorded and shows no history for a new hire without pay', () => {
    renderWithProviders(
      <ConfirmProvider>
        <PayTab current={null} revisions={[]} onWithdraw={vi.fn()} />
      </ConfirmProvider>,
    );
    expect(screen.getByText('No pay recorded yet.')).toBeInTheDocument();
    expect(screen.queryByText('Pay history')).not.toBeInTheDocument();
  });
});

const event = (id: string, changes: { field: string; from: string | null; to: string | null }[], note: string | null) => ({
  __typename: 'HrEmployeeEvent',
  id,
  kind: 'BANK_UPDATED',
  effective_date: '2026-06-01',
  changes: changes.map((change) => ({ __typename: 'HrFieldChange', ...change })),
  note,
  actor: { __typename: 'HrActor', user_id: 'u-hr', name: 'Asha Iyer' },
  created_at: '2026-06-01T10:00:00.000Z',
});
const history = (events: unknown[]): MockedResponse => ({ request: { query: HR_EMPLOYEE_HISTORY, variables: { id: 'e1' } }, result: { data: { hrEmployeeHistory: events } } });

describe('HistoryTab', () => {
  it('lists each event with its moved fields, empty sides as Not set and unknown fields by their path', async () => {
    renderWithProviders(<HistoryTab employeeId="e1" />, {
      mocks: [history([event('ev2', [{ field: 'bank.ifsc', from: null, to: 'HDFC0001234' }, { field: 'custom.badge', from: 'Blue', to: null }], null), event('ev1', [], 'First record')])],
    });
    expect(await screen.findByText('custom.badge')).toBeInTheDocument();
    expect(screen.getAllByText('Bank details updated')).toHaveLength(2);
    expect(screen.getByText('IFSC')).toBeInTheDocument();
    expect(screen.getAllByText(/Not set/)).toHaveLength(2);
    expect(screen.getByText('First record')).toBeInTheDocument();
    // One divider, between the two events.
    expect(within(screen.getByTestId('hr-history')).getAllByRole('separator')).toHaveLength(1);
  });

  it('says there is no history yet', async () => {
    renderWithProviders(<HistoryTab employeeId="e1" />, { mocks: [history([])] });
    expect(await screen.findByText('No history yet.')).toBeInTheDocument();
  });
});
