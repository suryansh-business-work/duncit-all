/**
 * The builder's settings column: the mode hint follows the mode picked, and
 * the close date keeps a real date, turns an unfinished one into "no date",
 * and clears. MUI X's sectioned picker field cannot be typed into under jsdom,
 * so the picker is a stand-in and what is checked is this panel's own mapping
 * of its onChange into the form.
 */
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';

vi.mock('@mui/x-date-pickers/DateTimePicker', () => ({
  DateTimePicker: ({ label, onChange, disablePast, slotProps }: { label: string; onChange: (date: Date | null) => void; disablePast: boolean; slotProps: { textField: { helperText: string } } }) => (
    <div data-testid="close-picker" data-disable-past={String(disablePast)}>
      <span>{label}</span>
      <span>{slotProps.textField.helperText}</span>
      <button type="button" onClick={() => onChange(new Date('2030-01-15T09:30:00.000Z'))}>pick</button>
      <button type="button" onClick={() => onChange(new Date('not a date'))}>half-typed</button>
      <button type="button" onClick={() => onChange(null)}>clear</button>
    </div>
  ),
}));

vi.mock('../../../components/image-drop-field/ImageDropField', () => ({
  default: ({ label }: { label: string }) => <div>{label}</div>,
}));

import SettingsPanel from './SettingsPanel';
import { emptySurveyForm, type ExternalSurveyFormValues } from './external-survey.types';

function CloseAt() {
  const value = useWatch<ExternalSurveyFormValues, 'close_at'>({ name: 'close_at' });
  return <p data-testid="close-at">{value ? value.toISOString() : 'none'}</p>;
}

function Harness({ children, values }: Readonly<{ children: ReactNode; values: ExternalSurveyFormValues }>) {
  const form = useForm<ExternalSurveyFormValues>({ defaultValues: values });
  return (
    <FormProvider {...form}>
      {children}
      <button type="button" onClick={() => form.setError('close_at', { message: 'Pick a later date' })}>fail</button>
      <CloseAt />
    </FormProvider>
  );
}

const renderPanel = (values: ExternalSurveyFormValues = emptySurveyForm()) =>
  render(
    <Harness values={values}>
      <SettingsPanel />
    </Harness>,
  );

describe('SettingsPanel', () => {
  it('names the section and explains the mode picked', () => {
    renderPanel({ ...emptySurveyForm(), mode: 'AUTH' });
    expect(screen.getByRole('region', { name: 'Survey settings' })).toBeInTheDocument();
    expect(screen.getByText(/People give their email at the end and confirm it with a code/)).toBeInTheDocument();
  });

  it('gives the anonymous hint for an anonymous survey', () => {
    renderPanel({ ...emptySurveyForm(), mode: 'UNAUTH' });
    expect(screen.getByText('Anyone with the link can answer without giving an email.')).toBeInTheDocument();
  });

  it('keeps a picked close date, only in the future, and clears it', () => {
    renderPanel();
    expect(screen.getByTestId('close-picker')).toHaveAttribute('data-disable-past', 'true');
    expect(screen.getByText('Leave empty to keep it open until you close it.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'pick' }));
    expect(screen.getByTestId('close-at')).toHaveTextContent('2030-01-15T09:30:00.000Z');

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(screen.getByTestId('close-at')).toHaveTextContent('none');
  });

  it('treats a half-typed date as no date rather than an invalid one', () => {
    renderPanel({ ...emptySurveyForm(), close_at: new Date('2030-01-15T09:30:00.000Z') });
    fireEvent.click(screen.getByRole('button', { name: 'half-typed' }));
    expect(screen.getByTestId('close-at')).toHaveTextContent('none');
  });

  it('shows the form error under the close date instead of its hint', () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'fail' }));
    expect(screen.getByText('Pick a later date')).toBeInTheDocument();
    expect(screen.queryByText('Leave empty to keep it open until you close it.')).not.toBeInTheDocument();
  });
});
