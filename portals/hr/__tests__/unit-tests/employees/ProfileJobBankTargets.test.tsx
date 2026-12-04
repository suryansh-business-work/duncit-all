import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { formatDay } from '@duncit/app-settings';
import { formatMonthKey } from '@duncit/utils';
import JobTab from '../../../src/pages/employees/profile/tabs/JobTab';
import BankTab from '../../../src/pages/employees/profile/tabs/BankTab';
import TargetsTab from '../../../src/pages/employees/profile/tabs/TargetsTab';
import { HR_EMPLOYEE_BANK_DETAILS, HR_EMPLOYEE_TARGETS } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { employeeRecord } from '../../mocks';

describe('JobTab', () => {
  it('shows the job in force, linking the manager to their record', () => {
    const job = { ...employeeRecord().job, manager_id: 'e2', manager: { id: 'e2', employee_code: 'EMP-0002', name: 'Ravi Kumar', job_title: 'Lead' }, probation_end_date: '2026-04-05', work_email: 'meera@duncit.com' };
    renderWithProviders(<JobTab employee={employeeRecord({ job })} />);
    expect(screen.getByRole('link', { name: 'Ravi Kumar · EMP-0002' })).toHaveAttribute('href', '/employees/e2');
    expect(screen.getByText(formatDay('2026-04-05'))).toBeInTheDocument();
    expect(screen.getByText('meera@duncit.com')).toBeInTheDocument();
    expect(screen.getByText('Full time')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.queryByText('Not set')).not.toBeInTheDocument();
  });

  it('says Not set for each detail the record leaves empty', () => {
    const job = { ...employeeRecord().job, department: null, work_location: null };
    renderWithProviders(<JobTab employee={employeeRecord({ job })} />);
    // Department, location, manager, probation end and work email.
    expect(screen.getAllByText('Not set')).toHaveLength(5);
    expect(screen.getByText(formatDay('2026-01-05'))).toBeInTheDocument();
  });
});

const STORED = { __typename: 'HrBankSummary', account_holder_name: 'Meera Nair', account_number_masked: 'XXXXXXXX9012', ifsc: 'HDFC0001234', bank_name: 'HDFC', pan_masked: 'XXXXX234F', uan: null };
const reveal = (result: MockedResponse['result'] | undefined, error?: Error): MockedResponse => ({ request: { query: HR_EMPLOYEE_BANK_DETAILS, variables: { id: 'e1' } }, ...(error ? { error } : { result }) });
const FULL = { __typename: 'HrBankDetails', account_holder_name: 'Meera Nair', account_number: '123456789012', ifsc: 'HDFC0001234', bank_name: 'HDFC', pan: 'ABCDE1234F', uan: null };

describe('BankTab', () => {
  it('shows masked details until asked, then the full account number and PAN, and masks them again on Hide', async () => {
    renderWithProviders(<BankTab employeeId="e1" bank={STORED} />, { mocks: [reveal({ data: { hrEmployeeBankDetails: FULL } })] });
    expect(screen.getByText('Every time the full account number and PAN are shown, it is written to the history.')).toBeInTheDocument();
    expect(screen.getByTestId('hr-bank-account-value')).toHaveTextContent('XXXXXXXX9012');
    expect(screen.getByText('Not set')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-bank-reveal'));
    await waitFor(() => expect(screen.getByTestId('hr-bank-account-value')).toHaveTextContent('123456789012'));
    expect(screen.getByTestId('hr-bank-pan-value')).toHaveTextContent('ABCDE1234F');
    expect(screen.getByTestId('hr-bank-reveal')).toHaveTextContent('Hide');
    expect(screen.queryByText(/written to the history/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-bank-reveal'));
    expect(screen.getByTestId('hr-bank-account-value')).toHaveTextContent('XXXXXXXX9012');
    expect(screen.getByTestId('hr-bank-pan-value')).toHaveTextContent('XXXXX234F');
  });

  it('keeps the details masked and says so when the server will not reveal them', async () => {
    renderWithProviders(<BankTab employeeId="e1" bank={STORED} />, { mocks: [reveal(undefined, new Error('Forbidden'))] });
    fireEvent.click(screen.getByTestId('hr-bank-reveal'));
    expect(await screen.findByText('Could not load this. Try again.')).toBeInTheDocument();
    expect(screen.getByTestId('hr-bank-account-value')).toHaveTextContent('XXXXXXXX9012');
    await waitFor(() => expect(screen.getByTestId('hr-bank-reveal')).toBeEnabled());
  });

  it('stays masked when the server answers with no details', async () => {
    renderWithProviders(<BankTab employeeId="e1" bank={STORED} />, { mocks: [reveal({ data: { hrEmployeeBankDetails: null } })] });
    fireEvent.click(screen.getByTestId('hr-bank-reveal'));
    await waitFor(() => expect(screen.getByTestId('hr-bank-reveal')).toBeEnabled());
    expect(screen.getByTestId('hr-bank-reveal')).toHaveTextContent('Show full details');
    expect(screen.getByTestId('hr-bank-account-value')).toHaveTextContent('XXXXXXXX9012');
  });

  it('offers nothing to reveal when no bank details are recorded', () => {
    const empty = { account_holder_name: null, account_number_masked: null, ifsc: null, bank_name: null, pan_masked: null, uan: null };
    renderWithProviders(<BankTab employeeId="e1" bank={empty} />);
    expect(screen.getByText('No bank details recorded.')).toBeInTheDocument();
    expect(screen.queryByTestId('hr-bank-reveal')).not.toBeInTheDocument();
  });

  it('counts a UAN alone as recorded details, with the rest Not set', () => {
    const uanOnly = { account_holder_name: null, account_number_masked: null, ifsc: null, bank_name: null, pan_masked: null, uan: '100200300400' };
    renderWithProviders(<BankTab employeeId="e1" bank={uanOnly} />);
    expect(screen.getByText('100200300400')).toBeInTheDocument();
    expect(screen.getAllByText('Not set')).toHaveLength(5);
  });
});

const target = (id: string, month: string, status: string, completion: number | null) => ({
  __typename: 'EmployeeTarget',
  id,
  employee: { __typename: 'EmployeeTargetPerson', user_id: 'u1', name: 'Meera Nair', email: 'meera@x.com' },
  month,
  goals: [],
  goal_count: 3,
  notes: null,
  status,
  submission: completion === null ? null : { __typename: 'EmployeeTargetSubmission', completion_percent: completion, achievements: [], updates: null, submitted_at: '2026-11-30T10:00:00.000Z', submission_count: 1 },
  review: null,
  reminder_active: false,
  revision: 1,
  assigned_by: { __typename: 'EmployeeTargetPerson', user_id: 'u-hr', name: 'Asha Iyer' },
  created_at: '2026-11-01T10:00:00.000Z',
});
const targets = (rows: unknown[] | null, error?: Error): MockedResponse => ({ request: { query: HR_EMPLOYEE_TARGETS, variables: { id: 'e1' } }, ...(error ? { error } : { result: { data: { hrEmployeeTargets: rows } } }) });

describe('TargetsTab', () => {
  it('lists each month with its status, goal count and completion, and links to the Targets console', async () => {
    renderWithProviders(<TargetsTab employeeId="e1" consoleUrl="https://targets.duncit.com/employee-targets" />, {
      mocks: [targets([target('t2', '2026-11', 'SUBMITTED', 80), target('t1', '2026-10', 'ASSIGNED', null)])],
    });
    expect(await screen.findByText(formatMonthKey('2026-11', 'en'))).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getAllByText('3')).toHaveLength(2);
    expect(screen.getByTestId('hr-open-targets')).toHaveAttribute('href', 'https://targets.duncit.com/employee-targets');
  });

  it('says there are no targets yet, with no console link when none is configured', async () => {
    renderWithProviders(<TargetsTab employeeId="e1" consoleUrl={null} />, { mocks: [targets([])] });
    expect(await screen.findByText('No monthly targets yet.')).toBeInTheDocument();
    expect(screen.queryByTestId('hr-open-targets')).not.toBeInTheDocument();
  });

  it('says the targets could not be loaded', async () => {
    renderWithProviders(<TargetsTab employeeId="e1" consoleUrl={null} />, { mocks: [targets(null, new Error('offline'))] });
    expect(await screen.findByText('Could not load this. Try again.')).toBeInTheDocument();
  });
});
