import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { z } from 'zod';
import type { HrTemplateLine } from '@duncit/utils';
import JobFields from '../../../src/pages/employees/fields/JobFields';
import PayFields from '../../../src/pages/employees/fields/PayFields';
import { HR_MANAGER_OPTIONS } from '../../../src/lib/employee-queries';
import { emptyJob } from '../../../src/pages/employees/fields/employee-fields.defaults';
import { renderWithProviders } from '../../testkit';
import { settingsRecord } from '../../mocks';
import { FormHarness, formValues } from './form-harness';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../mocks/picker-stub')).PickerStub,
}));

const values = () => formValues(screen.getByTestId('form-values'));
const managers: MockedResponse = { request: { query: HR_MANAGER_OPTIONS, variables: () => true }, result: { data: { hrManagerOptions: [] } }, maxUsageCount: Number.POSITIVE_INFINITY };

describe('JobFields', () => {
  it('suggests the probation end from the HR settings when the joining date is picked', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ job: emptyJob(null) }}>
        <JobFields prefix="job." settings={settingsRecord({ default_probation_months: 3 })} employeeId={null} suggestProbation />
      </FormHarness>,
      { mocks: [managers] },
    );
    fireEvent.change(screen.getByLabelText('Date of joining'), { target: { value: '2026-01-31' } });
    // 31 January plus three months lands on the last day of April.
    await waitFor(() => expect(values().job).toMatchObject({ date_of_joining: '2026-01-31', probation_end_date: '2026-04-30' }));
  });

  it('keeps a probation end HR already chose', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ job: { ...emptyJob(null), probation_end_date: '2026-02-15' } }}>
        <JobFields prefix="job." settings={settingsRecord({ default_probation_months: 3 })} employeeId={null} suggestProbation />
      </FormHarness>,
      { mocks: [managers] },
    );
    fireEvent.change(screen.getByLabelText('Date of joining'), { target: { value: '2026-01-31' } });
    await waitFor(() => expect(values().job).toMatchObject({ date_of_joining: '2026-01-31' }));
    expect(values().job).toMatchObject({ probation_end_date: '2026-02-15' });
  });

  it('suggests nothing without HR settings, and offers no saved departments', async () => {
    renderWithProviders(
      <FormHarness defaultValues={emptyJob(null)}>
        <JobFields settings={null} employeeId="e1" suggestProbation />
      </FormHarness>,
      { mocks: [managers] },
    );
    expect(screen.getByTestId('hr-notice')).toHaveValue(0);
    fireEvent.change(screen.getByLabelText('Date of joining'), { target: { value: '2026-01-31' } });
    await waitFor(() => expect(values()).toMatchObject({ date_of_joining: '2026-01-31', probation_end_date: '' }));
    fireEvent.mouseDown(screen.getByTestId('hr-department'));
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('leaves the probation end alone when the form does not ask for a suggestion', async () => {
    renderWithProviders(
      <FormHarness defaultValues={emptyJob(null)}>
        <JobFields settings={settingsRecord({ default_probation_months: 6, departments: ['Growth'] })} employeeId="e1" />
      </FormHarness>,
      { mocks: [managers] },
    );
    fireEvent.change(screen.getByLabelText('Date of joining'), { target: { value: '2026-01-31' } });
    await waitFor(() => expect(values()).toMatchObject({ date_of_joining: '2026-01-31', probation_end_date: '' }));
    fireEvent.mouseDown(screen.getByTestId('hr-department'));
    expect(await screen.findByRole('option', { name: 'Growth' })).toBeInTheDocument();
  });
});

const TEMPLATE: HrTemplateLine[] = [
  { label: 'Basic', type: 'EARNING', calc: 'PERCENT_OF_CTC', value: 50, target_linked: false },
  { label: 'HRA', type: 'EARNING', calc: 'PERCENT_OF_BASIC', value: 40, target_linked: false },
  { label: 'Special', type: 'EARNING', calc: 'BALANCE', value: 0, target_linked: false },
];
const pay = (over: Record<string, unknown> = {}) => ({ currency: 'INR', effective_from: '', reason: 'REVISION', note: '', annual_ctc: '', lines: [{ label: '', type: 'EARNING', monthly_amount: '', target_linked: false }], ...over });

describe('PayFields', () => {
  it('splits an annual CTC into pay lines with the salary template, totals included', async () => {
    renderWithProviders(
      <FormHarness defaultValues={pay()}>
        <PayFields template={TEMPLATE} showReason />
      </FormHarness>,
    );
    expect(screen.getByLabelText('Reason')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hr-pay-ctc'), { target: { value: '1200000' } });
    fireEvent.click(screen.getByTestId('hr-pay-apply-template'));
    // 12,00,000 a year is 1,00,000 a month: basic 50%, HRA 40% of basic, the balance to Special.
    await waitFor(() => expect(screen.getByTestId('hr-pay-amount-2')).toHaveValue(30000));
    expect(screen.getByTestId('hr-pay-amount-0')).toHaveValue(50000);
    expect(screen.getByTestId('hr-pay-amount-1')).toHaveValue(20000);
    expect(screen.getByTestId('hr-pay-total-gross')).toHaveTextContent('1,00,000.00');
    expect(screen.getByTestId('hr-pay-total-ctc')).toHaveTextContent('12,00,000.00');
  });

  it('reads a CTC that is not a number as zero, so only fixed lines keep an amount', async () => {
    const template: HrTemplateLine[] = [
      { label: 'Basic', type: 'EARNING', calc: 'FIXED', value: 15000, target_linked: false },
      { label: 'Bonus', type: 'EARNING', calc: 'PERCENT_OF_CTC', value: 10, target_linked: true },
    ];
    renderWithProviders(
      <FormHarness defaultValues={pay({ annual_ctc: 'twelve lakh' })}>
        <PayFields template={template} showReason={false} />
      </FormHarness>,
    );
    expect(screen.queryByLabelText('Reason')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-pay-apply-template'));
    await waitFor(() => expect(values().lines).toEqual([
      { label: 'Basic', type: 'EARNING', monthly_amount: '15000', target_linked: false },
      { label: 'Bonus', type: 'EARNING', monthly_amount: '0', target_linked: true },
    ]));
  });

  it('shows zero totals in rupees when the revision has no lines or currency yet', () => {
    renderWithProviders(
      <FormHarness defaultValues={{ currency: '', effective_from: '', reason: 'REVISION', note: '', annual_ctc: '' }}>
        <PayFields template={[]} showReason={false} />
      </FormHarness>,
    );
    expect(screen.getByText('Set up a salary template in HR settings to fill these lines from a CTC.')).toBeInTheDocument();
    expect(screen.getByTestId('hr-pay-apply-template')).toBeDisabled();
    expect(screen.queryByTestId('hr-pay-label-0')).not.toBeInTheDocument();
    expect(screen.getByTestId('hr-pay-total-net')).toHaveTextContent('₹0.00');
  });

  it('adds and removes lines, never below one', async () => {
    renderWithProviders(
      <FormHarness defaultValues={pay()}>
        <PayFields template={[]} showReason />
      </FormHarness>,
    );
    expect(screen.getByTestId('hr-pay-remove-0')).toBeDisabled();
    fireEvent.click(screen.getByTestId('hr-pay-add-line'));
    expect(await screen.findByTestId('hr-pay-label-1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('hr-pay-remove-0'));
    await waitFor(() => expect(screen.queryByTestId('hr-pay-label-1')).not.toBeInTheDocument());
    expect(values().lines).toHaveLength(1);
  });

  it('shows a rule broken by the lines as a whole above them', async () => {
    const schema = z.object({ lines: z.array(z.object({ monthly_amount: z.string() })).refine((lines) => lines.some((line) => Number(line.monthly_amount) > 0), 'Add at least one earning above zero') });
    renderWithProviders(
      <FormHarness defaultValues={pay()} schema={schema}>
        <PayFields template={TEMPLATE} showReason />
      </FormHarness>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Add at least one earning above zero');
  });

  it('shows a rule broken by one line on that line, with no banner above the lines', async () => {
    const schema = z.object({ lines: z.array(z.object({ label: z.string().min(1, 'Name this pay line') })) });
    renderWithProviders(
      <FormHarness defaultValues={pay()} schema={schema}>
        <PayFields template={TEMPLATE} showReason />
      </FormHarness>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('Name this pay line')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
