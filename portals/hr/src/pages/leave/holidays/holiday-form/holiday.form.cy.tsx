import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { HolidayForm } from '.';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../../../../__tests__/mocks/picker-stub')).PickerStub,
}));

const submit = () => fireEvent.click(screen.getByTestId('hr-holiday-form-submit'));

describe('HolidayForm', () => {
  it('adds a holiday on the day picked', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<HolidayForm holiday={null} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-25' } });
    fireEvent.change(screen.getByTestId('hr-holiday-name'), { target: { value: 'Christmas' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ date: '2026-12-25', name: 'Christmas' });
  });

  it('renames a holiday on its date, with the name trimmed', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<HolidayForm holiday={{ id: 'h1', date: '2026-11-08', name: 'Diwali' }} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-holiday-name'), { target: { value: '  Deepavali  ' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ date: '2026-11-08', name: 'Deepavali' });
  });

  it('asks for a date and a name when adding one with neither', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<HolidayForm holiday={null} onSubmit={onSubmit} onCancel={vi.fn()} />);
    submit();
    expect(await screen.findByText('Choose a valid date')).toBeInTheDocument();
    expect(screen.getByText('This is required')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a name longer than the limit', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<HolidayForm holiday={{ id: 'h1', date: '2026-01-26', name: 'Republic Day' }} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('hr-holiday-name'), { target: { value: 'x'.repeat(81) } });
    submit();
    expect(await screen.findByText('Must be at most 80 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
