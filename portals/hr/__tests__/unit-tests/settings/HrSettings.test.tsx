import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { HrSettingsInput } from '@duncit/gql-types';
import HrSettingsPage from '../../../src/pages/settings/HrSettingsPage';
import { HrSettingsForm, hrSettingsSchema, valuesFromSettings } from '../../../src/pages/settings/hr-settings-form';
import { UPDATE_HR_SETTINGS } from '../../../src/lib/settings-queries';
import { renderWithProviders } from '../../testkit';
import { collectToasts, refusal, settingsMock, settingsRecord } from '../../mocks';

const SAVED: HrSettingsInput = {
  employee_code_prefix: 'DUN',
  employee_code_digits: 4,
  default_currency: 'INR',
  default_notice_period_days: 30,
  default_probation_months: 3,
  departments: [],
  work_locations: ['Pune'],
  salary_template: [{ label: 'Basic', type: 'EARNING', calc: 'FIXED', value: 20000, target_linked: false }],
};
const saveMock = (result: MockedResponse['result']): MockedResponse => ({ request: { query: UPDATE_HR_SETTINGS, variables: { input: SAVED } }, result });
const type = async (testId: string, value: string) => fireEvent.change(await screen.findByTestId(testId), { target: { value } });

/** Prefix "dun", Growth removed, Pune added and a fixed 20,000 basic line — the edits behind SAVED. */
async function editSettings() {
  await screen.findByTestId('hr-settings-form');
  await type('hr-settings-prefix', 'dun');
  fireEvent.click(screen.getByTestId('hr-settings-departments-remove-0'));
  fireEvent.click(screen.getByTestId('hr-settings-work_locations-add'));
  await type('hr-settings-work_locations-0', 'Pune');
  fireEvent.click(screen.getByTestId('hr-template-add'));
  await type('hr-template-label-0', 'Basic');
  await type('hr-template-value-0', '20000');
  fireEvent.click(screen.getByTestId('hr-settings-save'));
}

describe('HrSettingsPage', () => {
  const toasts = collectToasts();
  beforeEach(toasts.start);
  afterEach(() => {
    toasts.stop();
    toasts.toasts.length = 0;
  });

  it('saves the cleaned settings: an uppercase prefix, the lists as edited and the template as numbers', async () => {
    renderWithProviders(<HrSettingsPage />, { mocks: [settingsMock(), saveMock({ data: { updateHrSettings: settingsRecord({ employee_code_prefix: 'DUN', departments: [], work_locations: ['Pune'] }) } })] });
    await editSettings();
    await waitFor(() => expect(toasts.toasts).toContainEqual({ message: 'HR settings saved', severity: 'success' }));
  });

  it('says why the server refused the settings', async () => {
    renderWithProviders(<HrSettingsPage />, { mocks: [settingsMock(), saveMock(refusal('Only HR admins can change HR settings', 'FORBIDDEN'))] });
    await editSettings();
    await waitFor(() => expect(toasts.toasts).toContainEqual({ message: 'Only HR admins can change HR settings', severity: 'error' }));
  });
});

describe('HrSettingsForm next-code preview', () => {
  it('starts at 1 with the fewest digits and no dash when the server preview has no number and the boxes are empty', async () => {
    renderWithProviders(<HrSettingsForm settings={settingsRecord({ next_employee_code: 'pending' })} onSubmit={vi.fn()} />);
    await type('hr-settings-prefix', '');
    await type('hr-settings-digits', '');
    await waitFor(() => expect(screen.getByTestId('hr-settings-next-code')).toHaveTextContent('The next hire gets 01.'));
  });
});

describe('HrSettingsForm salary template', () => {
  it('shows a rule broken by the template as a whole above it, and stops showing it once fixed', async () => {
    const template = [
      { label: 'Basic', type: 'EARNING' as const, calc: 'FIXED' as const, value: 20000, target_linked: false },
      { label: 'Special', type: 'EARNING' as const, calc: 'BALANCE' as const, value: 0, target_linked: false },
      { label: 'Other', type: 'EARNING' as const, calc: 'BALANCE' as const, value: 0, target_linked: false },
    ];
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<HrSettingsForm settings={settingsRecord({ salary_template: template })} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('hr-settings-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only one line can take the balance');
    fireEvent.click(screen.getByTestId('hr-template-remove-2'));
    fireEvent.click(screen.getByTestId('hr-settings-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSubmit.mock.calls[0][0].salary_template).toEqual([
      { label: 'Basic', type: 'EARNING', calc: 'FIXED', value: 20000, target_linked: false },
      { label: 'Special', type: 'EARNING', calc: 'BALANCE', value: 0, target_linked: false },
    ]);
  });

  it('says what linking a line to targets does', () => {
    const template = [{ label: 'Basic', type: 'EARNING' as const, calc: 'FIXED' as const, value: 20000, target_linked: false }];
    renderWithProviders(<HrSettingsForm settings={settingsRecord({ salary_template: template })} onSubmit={vi.fn()} />);
    expect(screen.getByText('Paid in proportion to the reviewed monthly target.')).toBeInTheDocument();
  });

  it('shows a rule broken by one line on that line only', async () => {
    const template = [{ label: 'Basic', type: 'EARNING' as const, calc: 'FIXED' as const, value: 20000, target_linked: false }];
    renderWithProviders(<HrSettingsForm settings={settingsRecord({ salary_template: template })} onSubmit={vi.fn()} />);
    await type('hr-template-value-0', '-5');
    fireEvent.click(screen.getByTestId('hr-settings-save'));
    expect(await screen.findByText('Enter an amount from 0 to 100000000')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('hrSettingsSchema template amounts', () => {
  const t = ((key: string) => key) as Parameters<typeof hrSettingsSchema>[0];
  const withLine = (value: string, calc: 'FIXED' | 'BALANCE' = 'FIXED') => ({
    ...valuesFromSettings(settingsRecord()),
    salary_template: [{ label: 'Basic', type: 'EARNING' as const, calc, value, target_linked: false }],
  });
  const valueIssues = (value: string) => {
    const result = hrSettingsSchema(t).safeParse(withLine(value));
    return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
  };

  it('refuses an amount that is not a number, below zero or above the cap', () => {
    expect(valueIssues('abc')).toEqual(['salary_template.0.value:hrEmployee.form.amountInvalid']);
    expect(valueIssues('-1')).toEqual(['salary_template.0.value:hrEmployee.form.amountInvalid']);
    expect(valueIssues('100000001')).toEqual(['salary_template.0.value:hrEmployee.form.amountInvalid']);
    expect(valueIssues('100000000')).toEqual([]);
  });

  it('reads an empty amount as zero', () => {
    expect(hrSettingsSchema(t).parse(withLine('')).salary_template[0].value).toBe(0);
  });
});
