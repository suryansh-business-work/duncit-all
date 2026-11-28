import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { PreparePayrollForm } from '.';

vi.mock('@mui/x-date-pickers/DatePicker', async () => ({
  DatePicker: (await import('../../../../../__tests__/mocks/picker-stub')).PickerStub,
}));

const submit = () => fireEvent.click(screen.getByTestId('hr-prepare-payroll-form-submit'));

describe('PreparePayrollForm', () => {
  it('prepares the month it offers', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<PreparePayrollForm defaultMonth="2026-11" onSubmit={onSubmit} onCancel={vi.fn()} />);
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ month: '2026-11' });
  });

  it('prepares the month picked instead, as a YYYY-MM key', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<PreparePayrollForm defaultMonth="2026-11" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-09' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ month: '2026-09' });
  });

  it('asks for a month when none is picked or the pick is unreadable, and sends nothing', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PreparePayrollForm defaultMonth="" onSubmit={onSubmit} onCancel={vi.fn()} />);
    submit();
    expect(await screen.findByText('Choose a month')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: 'never' } });
    submit();
    await waitFor(() => expect(screen.getByText('Choose a month')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-10' } });
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '' } });
    submit();
    await waitFor(() => expect(screen.getByText('Choose a month')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels without preparing anything', () => {
    const onCancel = vi.fn();
    const onSubmit = vi.fn();
    renderWithProviders(<PreparePayrollForm defaultMonth="2026-11" onSubmit={onSubmit} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('hr-prepare-payroll-form-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
