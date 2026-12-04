import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { z } from 'zod';
import DayField from '../../../src/pages/employees/fields/DayField';
import MonthField from '../../../src/components/fields/MonthField';
import BankFields from '../../../src/pages/employees/fields/BankFields';
import { renderWithProviders } from '../../testkit';
import { FormHarness, formValues } from './form-harness';

interface StubProps {
  label: string;
  value: Date | null;
  onChange: (next: Date | null) => void;
  slotProps?: { textField?: { helperText?: ReactNode; slotProps?: { htmlInput?: Record<string, string> } } };
}

/**
 * MUI X's sectioned field is the pickers' own concern; this stand-in keeps the
 * contract the HR fields rely on — the Date handed to onChange, the helper
 * text, and the input props (where the field's test id goes).
 */
vi.mock('@mui/x-date-pickers/DatePicker', () => ({
  DatePicker: ({ label, value, onChange, slotProps }: StubProps) => {
    const picked = (text: string) => {
      if (!text) return null;
      if (text === 'garbage') return new Date(Number.NaN);
      const [year, month, day] = text.split('-').map(Number);
      return new Date(year, month - 1, day || 1);
    };
    return (
      <div>
        <input aria-label={label} {...slotProps?.textField?.slotProps?.htmlInput} onChange={(event) => onChange(picked(event.target.value))} />
        <output aria-label={`${label} shown`}>{value ? value.toDateString() : ''}</output>
        <p>{slotProps?.textField?.helperText}</p>
      </div>
    );
  },
}));

const values = () => formValues(screen.getByTestId('form-values'));

describe('DayField', () => {
  it('stores the picked day as YYYY-MM-DD and shows the stored day', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ joined: '2026-01-05' }}>
        <DayField name="joined" label="Joined" hint="The first day" testId="hr-joined" />
      </FormHarness>,
    );
    expect(screen.getByLabelText('Joined shown')).toHaveTextContent(new Date(2026, 0, 5).toDateString());
    expect(screen.getByText('The first day')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hr-joined'), { target: { value: '2026-03-09' } });
    await waitFor(() => expect(values()).toEqual({ joined: '2026-03-09' }));
  });

  it('stores an empty day when the picker is cleared or holds an unreadable date', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ joined: '2026-01-05' }}>
        <DayField name="joined" label="Joined" testId="hr-joined" />
      </FormHarness>,
    );
    fireEvent.change(screen.getByTestId('hr-joined'), { target: { value: 'garbage' } });
    await waitFor(() => expect(values()).toEqual({ joined: '' }));
    fireEvent.change(screen.getByTestId('hr-joined'), { target: { value: '2026-03-09' } });
    await waitFor(() => expect(values()).toEqual({ joined: '2026-03-09' }));
    fireEvent.change(screen.getByTestId('hr-joined'), { target: { value: '' } });
    await waitFor(() => expect(values()).toEqual({ joined: '' }));
  });

  it('shows nothing for a value that is not a day string, and carries no test id when none is given', () => {
    renderWithProviders(
      <FormHarness defaultValues={{ joined: null }}>
        <DayField name="joined" label="Joined" />
      </FormHarness>,
    );
    expect(screen.getByLabelText('Joined shown')).toHaveTextContent('');
    expect(screen.getByLabelText('Joined')).not.toHaveAttribute('data-testid');
  });

  it('shows the rule that failed in place of the hint', async () => {
    const schema = z.object({ joined: z.string().min(1, 'Pick the joining day') });
    renderWithProviders(
      <FormHarness defaultValues={{ joined: '' }} schema={schema}>
        <DayField name="joined" label="Joined" hint="The first day" testId="hr-joined" />
      </FormHarness>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'check' }));
    expect(await screen.findByText('Pick the joining day')).toBeInTheDocument();
    expect(screen.queryByText('The first day')).not.toBeInTheDocument();
  });
});

describe('MonthField', () => {
  it('stores the picked month as its YYYY-MM key and an empty key once cleared', async () => {
    renderWithProviders(
      <FormHarness defaultValues={{ month: '2026-11' }}>
        <MonthField name="month" label="Month" testId="hr-month" />
      </FormHarness>,
    );
    expect(screen.getByLabelText('Month shown')).toHaveTextContent(new Date(2026, 10, 1).toDateString());
    fireEvent.change(screen.getByTestId('hr-month'), { target: { value: '2026-12' } });
    await waitFor(() => expect(values()).toEqual({ month: '2026-12' }));
    fireEvent.change(screen.getByTestId('hr-month'), { target: { value: 'garbage' } });
    await waitFor(() => expect(values()).toEqual({ month: '' }));
  });

  it('puts no empty test id on the input when the caller passes none', () => {
    renderWithProviders(
      <FormHarness defaultValues={{ month: '' }}>
        <MonthField name="month" label="Month" testId="" />
      </FormHarness>,
    );
    expect(screen.getByLabelText('Month')).not.toHaveAttribute('data-testid');
  });
});

describe('BankFields', () => {
  const blank = { account_holder_name: '', account_number: '', ifsc: '', bank_name: '', pan: '', uan: '' };

  it('says an empty account number or PAN keeps the stored, masked value', () => {
    const stored = { account_holder_name: 'Meera Nair', account_number_masked: 'XXXXXX1234', ifsc: 'HDFC0001234', bank_name: 'HDFC', pan_masked: 'XXXXX234F', uan: null };
    renderWithProviders(
      <FormHarness defaultValues={blank}>
        <BankFields stored={stored} />
      </FormHarness>,
    );
    expect(screen.getByText('Leave empty to keep XXXXXX1234.')).toBeInTheDocument();
    expect(screen.getByText('Leave empty to keep XXXXX234F.')).toBeInTheDocument();
  });

  it('offers no keep hint when nothing secret is stored yet', () => {
    const stored = { account_holder_name: null, account_number_masked: null, ifsc: null, bank_name: null, pan_masked: null, uan: null };
    renderWithProviders(
      <FormHarness defaultValues={blank}>
        <BankFields stored={stored} />
      </FormHarness>,
    );
    expect(screen.queryByText(/Leave empty to keep/)).not.toBeInTheDocument();
    expect(screen.getByTestId('hr-bank-account')).toHaveValue('');
  });
});
