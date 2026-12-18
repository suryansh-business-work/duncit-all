/** Opening and closing the till on their own: the drawer cash rules and the closing note. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CloseShiftForm, OpenShiftForm } from './shift.form';

describe('OpenShiftForm', () => {
  it('takes an empty box as the last count, and a count of zero', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<OpenShiftForm onSubmit={onSubmit} />);
    expect(screen.getByText('Leave empty to use what the last shift counted.')).toBeTruthy();
    expect(screen.queryByTestId('open-shift-cancel')).toBeNull();
    fireEvent.click(screen.getByTestId('open-shift-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ opening_cash: '' }, expect.anything());
    fireEvent.change(screen.getByLabelText('Cash in the drawer (₹)'), { target: { value: '12.345' } });
    fireEvent.click(screen.getByTestId('open-shift-submit'));
    expect(await screen.findByText('Enter an amount like 250 or 250.50')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cash in the drawer (₹)'), { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('open-shift-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
  });
});

describe('CloseShiftForm', () => {
  it('needs the cash counted, keeps the note within its bound, and Cancel leaves', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const onCancel = vi.fn();
    render(<CloseShiftForm onSubmit={onSubmit} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect(await screen.findByText('Enter an amount like 250 or 250.50')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cash counted (₹)'), { target: { value: '540' } });
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: 'x'.repeat(301) } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect(await screen.findByText('Keep it under 300 characters')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: ' Paid the milkman ' } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ counted_cash: '540', note: 'Paid the milkman' }, expect.anything());
    fireEvent.click(screen.getByTestId('close-shift-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
