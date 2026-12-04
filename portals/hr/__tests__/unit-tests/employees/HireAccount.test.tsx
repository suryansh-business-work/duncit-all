import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route, useNavigate } from 'react-router';
import { formatDay } from '@duncit/app-settings';
import HireEmployeePage from '../../../src/pages/employees/hire/HireEmployeePage';
import ReviewStep from '../../../src/pages/employees/hire/hire-employee/ReviewStep';
import { initialHireValues } from '../../../src/pages/employees/hire/hire-employee';
import { HR_ACCOUNT_OPTIONS, HR_MANAGER_OPTIONS } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { settingsMock, settingsRecord } from '../../mocks';
import { FormHarness } from './form-harness';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../mocks/picker-stub')).PickerStub,
}));

const option = (id: string, name: string, email: string | null, has_hr_record = false) => ({ __typename: 'HrAccountOption', id, name, email, phone: null, photo: null, has_hr_record });
const accounts: MockedResponse = {
  request: { query: HR_ACCOUNT_OPTIONS, variables: () => true },
  result: { data: { hrAccountOptions: [option('u1', 'Meera Nair', 'meera@x.com'), option('u2', 'Ravi Kumar', 'ravi@x.com', true), option('u3', 'Asha', null)] } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};
const managers: MockedResponse = { request: { query: HR_MANAGER_OPTIONS, variables: () => true }, result: { data: { hrManagerOptions: [] } }, maxUsageCount: Number.POSITIVE_INFINITY };

/** Opens the hire form with `state` in the route, as a link from elsewhere in the console might. */
function Start({ state }: Readonly<{ state: unknown }>) {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/employees/new', { state })}>start</button>;
}

async function renderHire(state: unknown = null) {
  renderWithProviders(<></>, {
    mocks: [settingsMock(), managers, accounts],
    routes: (
      <>
        <Route path="/" element={<Start state={state} />} />
        <Route path="/employees" element={<div>DIRECTORY</div>} />
        <Route path="/employees/new" element={<HireEmployeePage />} />
      </>
    ),
  });
  fireEvent.click(screen.getByRole('button', { name: 'start' }));
  return screen.findByTestId('hr-hire-code');
}

const next = () => fireEvent.click(screen.getByTestId('hr-hire-next'));
const type = async (testId: string, value: string) => fireEvent.change(await screen.findByTestId(testId), { target: { value } });

describe('Hire: choosing the account', () => {
  it('searches accounts, cannot pick one already on record, and fills the names from the one picked', async () => {
    await renderHire();
    expect(screen.getByText('Type at least 2 letters of a name, email or phone.')).toBeInTheDocument();
    await type('hr-hire-account', 'me');
    const onRecord = await screen.findByRole('option', { name: 'Ravi Kumar · ravi@x.com — This account already has an HR record' });
    expect(onRecord).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: 'Asha' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Meera Nair · meera@x.com' }));
    expect(screen.getByTestId('hr-hire-account')).toHaveValue('Meera Nair · meera@x.com');
    next();
    await waitFor(() => expect(screen.getByTestId('hr-first-name')).toHaveValue('Meera'));
    expect(screen.getByTestId('hr-last-name')).toHaveValue('Nair');
  });

  it('keeps names already filled when another account is picked, and asks again once the pick is cleared', async () => {
    await renderHire();
    await type('hr-hire-account', 'me');
    fireEvent.click(await screen.findByRole('option', { name: 'Meera Nair · meera@x.com' }));
    // MUI shows the clear button on hover only, so it is found by its label rather than its role.
    fireEvent.click(screen.getByLabelText('Clear'));
    next();
    expect(await screen.findByText('Pick an account')).toBeInTheDocument();
    await type('hr-hire-account', 'as');
    fireEvent.click(await screen.findByRole('option', { name: 'Asha' }));
    next();
    await waitFor(() => expect(screen.getByTestId('hr-first-name')).toHaveValue('Meera'));
    expect(screen.getByTestId('hr-last-name')).toHaveValue('Nair');
  });

  it('starts from an account handed over without an email', async () => {
    await renderHire({ account: { id: 'u3', name: 'Asha' } });
    expect(screen.getByTestId('hr-hire-account')).toHaveValue('Asha');
    next();
    await waitFor(() => expect(screen.getByTestId('hr-first-name')).toHaveValue('Asha'));
  });

  it('opens with no account picked when the account handed over has no id', async () => {
    await renderHire({ account: { name: 'Nobody' } });
    expect(screen.getByTestId('hr-hire-account')).toHaveValue('');
  });

  it('goes back to the directory on Cancel', async () => {
    await renderHire();
    fireEvent.click(screen.getByTestId('hr-hire-back'));
    expect(await screen.findByText('DIRECTORY')).toBeInTheDocument();
  });
});

describe('Hire: the review of a new account without pay or bank details', () => {
  it('reads back the new sign-in email, the code in capitals and that pay and bank come later', async () => {
    await renderHire();
    fireEvent.click(screen.getByLabelText('New to Duncit'));
    await type('hr-hire-new-email', 'asha@x.com');
    await type('hr-hire-code', 'dn-7');
    next();
    await type('hr-first-name', 'Asha');
    await type('hr-last-name', 'Iyer');
    next();
    await type('hr-job-title', 'Analyst');
    fireEvent.change(await screen.findByLabelText('Date of joining'), { target: { value: '2026-03-01' } });
    next();
    fireEvent.click(await screen.findByRole('switch', { name: /Add pay now/ }));
    next();
    await screen.findByTestId('hr-bank-holder');
    next();
    const review = await screen.findByTestId('hr-hire-review');
    expect(review).toHaveTextContent('New account: asha@x.com');
    expect(review).toHaveTextContent('DN-7');
    expect(review).toHaveTextContent('Asha Iyer');
    expect(review).toHaveTextContent('No pay yet');
    expect(review).toHaveTextContent('No bank details yet');
    expect(screen.queryByTestId('hr-pay-totals')).not.toBeInTheDocument();
  });
});

describe('ReviewStep on its own', () => {
  const base = initialHireValues(settingsRecord(), null);

  it('says Not set for every detail still empty, and adds up pay in rupees when no currency is set', () => {
    const values = { ...base, pay: { ...base.pay, currency: '', lines: [{ label: 'Basic', type: 'EARNING', monthly_amount: '25000.5', target_linked: false }] } };
    renderWithProviders(
      <FormHarness defaultValues={values}>
        <ReviewStep nextCode="EMP-0009" />
      </FormHarness>,
    );
    const rows = screen.getAllByText('Not set');
    // Full name, job title, department, manager, joining day and probation end (the account line is checked below).
    expect(rows).toHaveLength(6);
    expect(screen.getByText('Existing account: Not set')).toBeInTheDocument();
    expect(screen.getByText('EMP-0009')).toBeInTheDocument();
    expect(screen.getByTestId('hr-pay-total-gross')).toHaveTextContent('₹25,000.50');
  });

  it('names the manager and reads back bank details given only as an account number', () => {
    const manager = { id: 'e2', employee_code: 'EMP-0002', name: 'Ravi Kumar', job_title: null };
    const values = {
      ...base,
      account: { id: 'u1', name: 'Meera Nair', email: null },
      job: { ...base.job, job_title: 'Analyst', department: 'Growth', manager, date_of_joining: '2026-03-01', probation_end_date: '2026-06-01' },
      bank: { ...base.bank, account_number: '123456789012', bank_name: 'HDFC' },
    };
    renderWithProviders(
      <FormHarness defaultValues={values}>
        <ReviewStep nextCode="EMP-0009" />
      </FormHarness>,
    );
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText(formatDay('2026-06-01'))).toBeInTheDocument();
    expect(screen.getByText('HDFC')).toBeInTheDocument();
    expect(screen.queryByText('No bank details yet')).not.toBeInTheDocument();
  });
});
