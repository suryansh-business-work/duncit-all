import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route, useNavigate, useParams } from 'react-router';
import { formatDay } from '@duncit/app-settings';
import HireEmployeePage from '../../../src/pages/employees/hire/HireEmployeePage';
import { HIRE_HR_EMPLOYEE, HR_MANAGER_OPTIONS, type HireVars } from '../../../src/lib/employee-queries';
import { renderWithProviders } from '../../testkit';
import { collectToasts, profileRecord, refusal, settingsMock } from '../../mocks';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../mocks/picker-stub')).PickerStub,
}));

const ACCOUNT = { id: 'u1', name: 'Meera Nair', email: 'meera@x.com' };
const managers: MockedResponse = { request: { query: HR_MANAGER_OPTIONS, variables: () => true }, result: { data: { hrManagerOptions: [] } }, maxUsageCount: Number.POSITIVE_INFINITY };

/** Opens the hire form the way the unrecorded-accounts banner does: with the account in the route state. */
function Start() {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/employees/new', { state: { account: ACCOUNT } })}>start</button>;
}

function Hired() {
  return <div>PROFILE {useParams().id}</div>;
}

/** A hire mutation the server answers with `answer`, recording the variables of each attempt. */
function hireMock(sent: HireVars[], answer: MockedResponse['result']): MockedResponse {
  return {
    request: {
      query: HIRE_HR_EMPLOYEE,
      variables: (vars: Record<string, unknown>) => {
        sent.push(vars as HireVars);
        return true;
      },
    },
    result: answer,
  };
}

function renderHire(mocks: MockedResponse[]) {
  renderWithProviders(<></>, {
    mocks: [settingsMock(), managers, ...mocks],
    routes: (
      <>
        <Route path="/" element={<Start />} />
        <Route path="/employees/new" element={<HireEmployeePage />} />
        <Route path="/employees/:id" element={<Hired />} />
      </>
    ),
  });
  fireEvent.click(screen.getByRole('button', { name: 'start' }));
}

const next = () => fireEvent.click(screen.getByTestId('hr-hire-next'));
const type = async (testId: string, value: string) => fireEvent.change(await screen.findByTestId(testId), { target: { value } });

/** Account → personal → job → pay → bank → review, with a valid hire. */
async function walkToReview() {
  await screen.findByTestId('hr-hire-code');
  next();
  await waitFor(() => expect(screen.getByTestId('hr-first-name')).toHaveValue('Meera'));
  next();
  await type('hr-job-title', 'Analyst');
  fireEvent.change(await screen.findByLabelText('Date of joining'), { target: { value: '2026-03-01' } });
  next();
  // The pay starts on the joining date unless HR picks another day.
  expect(await screen.findByLabelText('Effective from value')).toHaveTextContent(new Date(2026, 2, 1).toDateString());
  await type('hr-pay-label-0', 'Basic');
  await type('hr-pay-amount-0', '40000');
  next();
  await type('hr-bank-holder', 'Meera Nair');
  await type('hr-bank-account', '123456789012');
  await type('hr-bank-ifsc', 'HDFC0001234');
  await type('hr-bank-name', 'HDFC');
  next();
  return screen.findByTestId('hr-hire-review');
}

describe('Hiring someone end to end', () => {
  const toasts = collectToasts();
  beforeEach(toasts.start);
  afterEach(() => {
    toasts.stop();
    toasts.toasts.length = 0;
  });

  it('reads the whole hire back, sends it once and opens the new record', async () => {
    const sent: HireVars[] = [];
    renderHire([hireMock(sent, { data: { hireHrEmployee: profileRecord() } })]);
    const review = await walkToReview();
    expect(review).toHaveTextContent('Existing account: Meera Nair');
    expect(review).toHaveTextContent('EMP-0002');
    expect(review).toHaveTextContent('Analyst');
    expect(review).toHaveTextContent('Full time');
    expect(review).toHaveTextContent(formatDay('2026-03-01'));
    // Probation from HR settings: three months after joining.
    expect(review).toHaveTextContent(formatDay('2026-06-01'));
    expect(screen.getByTestId('hr-pay-total-gross')).toHaveTextContent('₹40,000.00');
    expect(screen.getByTestId('hr-pay-total-ctc')).toHaveTextContent('₹4,80,000.00');
    expect(review).toHaveTextContent('Meera Nair · HDFC · HDFC0001234');

    fireEvent.click(screen.getByTestId('hr-hire-submit'));
    expect(await screen.findByText('PROFILE e1')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0].input).toMatchObject({
      account_user_id: 'u1',
      new_account: null,
      employee_code: null,
      personal: { first_name: 'Meera', last_name: 'Nair' },
      job: { job_title: 'Analyst', date_of_joining: '2026-03-01', probation_end_date: '2026-06-01', notice_period_days: 30 },
      compensation: { reason: 'HIRE', currency: 'INR', effective_from: '2026-03-01', components: [{ label: 'Basic', type: 'EARNING', monthly_amount: 40000, target_linked: false }] },
      bank: { account_holder_name: 'Meera Nair', ifsc: 'HDFC0001234', bank_name: 'HDFC' },
    });
    expect(sent[0].input.client_request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(toasts.toasts).toContainEqual({ message: 'Employee hired', severity: 'success' });
  });

  it('retries a refused hire with the same request id, and a changed hire with a new one', async () => {
    const sent: HireVars[] = [];
    const refused = refusal('This account already has an HR record', 'BAD_USER_INPUT');
    renderHire([hireMock(sent, refused), hireMock(sent, refused), hireMock(sent, refused)]);
    await walkToReview();
    fireEvent.click(screen.getByTestId('hr-hire-submit'));
    await waitFor(() => expect(toasts.toasts).toContainEqual({ message: 'This account already has an HR record', severity: 'error' }));
    expect(screen.getByTestId('hr-hire-review')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('hr-hire-submit')).toBeEnabled());
    fireEvent.click(screen.getByTestId('hr-hire-submit'));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].input.client_request_id).toBe(sent[0].input.client_request_id);

    await waitFor(() => expect(screen.getByTestId('hr-hire-back')).toBeEnabled());
    fireEvent.click(screen.getByTestId('hr-hire-back'));
    await type('hr-bank-name', 'HDFC Bank');
    next();
    fireEvent.click(await screen.findByTestId('hr-hire-submit'));
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2].input.bank).toMatchObject({ bank_name: 'HDFC Bank' });
    expect(sent[2].input.client_request_id).not.toBe(sent[0].input.client_request_id);
  });

  it('keeps a pay start HR already has and flags it once the joining date moves after it', async () => {
    renderHire([]);
    await screen.findByTestId('hr-hire-code');
    next();
    await waitFor(() => expect(screen.getByTestId('hr-first-name')).toHaveValue('Meera'));
    next();
    await type('hr-job-title', 'Analyst');
    fireEvent.change(await screen.findByLabelText('Date of joining'), { target: { value: '2026-03-01' } });
    next();
    await screen.findByTestId('hr-pay-label-0');
    fireEvent.click(screen.getByTestId('hr-hire-back'));
    fireEvent.change(await screen.findByLabelText('Date of joining'), { target: { value: '2026-03-05' } });
    next();
    expect(await screen.findByLabelText('Effective from value')).toHaveTextContent(new Date(2026, 2, 1).toDateString());
    await type('hr-pay-label-0', 'Basic');
    await type('hr-pay-amount-0', '40000');
    next();
    expect(await screen.findByText('Pay cannot start before the joining date')).toBeInTheDocument();
    expect(screen.queryByTestId('hr-bank-holder')).not.toBeInTheDocument();
  });
});
