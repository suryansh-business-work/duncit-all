import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import { LineAdjustmentForm } from '.';

const fill = (label: string, amount: string) => {
  fireEvent.change(screen.getByTestId('hr-line-adjustment-label'), { target: { value: label } });
  fireEvent.change(screen.getByTestId('hr-line-adjustment-amount'), { target: { value: amount } });
};
const submit = () => fireEvent.click(screen.getByTestId('hr-line-adjustment-form-submit'));

describe('LineAdjustmentForm', () => {
  it('adds an earning to the paisa with the label and note trimmed, then clears for the next one', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<LineAdjustmentForm currency="INR" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fill('  Festival bonus ', '2500.75');
    fireEvent.change(screen.getByTestId('hr-line-adjustment-note'), { target: { value: ' Diwali ' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ label: 'Festival bonus', type: 'EARNING', amount: 2500.75, note: 'Diwali' });
    await waitFor(() => expect(screen.getByTestId('hr-line-adjustment-label')).toHaveValue(''));
  });

  it('refuses an amount with more than two decimals', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LineAdjustmentForm currency="INR" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fill('Bonus', '100.555');
    submit();
    expect(await screen.findByText('Use at most two decimals')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a zero or negative amount', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LineAdjustmentForm currency="INR" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fill('Bonus', '0');
    submit();
    expect(await screen.findByText('Enter an amount above zero')).toBeInTheDocument();
    fill('Bonus', '-50');
    submit();
    await waitFor(() => expect(screen.getByText('Enter an amount above zero')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for a label and an amount when they are left empty', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<LineAdjustmentForm currency="INR" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fill('   ', '');
    submit();
    expect(await screen.findByText('This is required')).toBeInTheDocument();
    expect(screen.getByText('Enter a number')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps what was typed when the server refuses it', async () => {
    const onSubmit = vi.fn().mockResolvedValue(false);
    renderWithProviders(<LineAdjustmentForm currency="INR" onSubmit={onSubmit} onCancel={vi.fn()} />);
    fill('Recovery', '400');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('hr-line-adjustment-label')).toHaveValue('Recovery');
  });
});
