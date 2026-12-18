/** The refund request on its own: up to what may be refunded, to a method the bill can take, with a reason. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import RefundForm from './refund.form';
import type { RefundMethods } from './refund.types';

const mount = (methods: RefundMethods = ['ORIGINAL_UPI', 'CASH_DRAWER']) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<RefundForm maxPaise={3000} methods={methods} symbol="₹" onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

describe('RefundForm', () => {
  it('opens on the first method, refuses too much and no reason, then hands on the request', async () => {
    const { onSubmit } = mount();
    expect(screen.getByText('Up to ₹30 can be refunded.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: '31' } });
    fireEvent.click(screen.getByTestId('refund-submit'));
    expect(await screen.findByText('That is more than ₹30')).toBeTruthy();
    expect(screen.getByText('Write a reason')).toBeTruthy();
    fireEvent.mouseDown(screen.getByLabelText('Refund to'));
    fireEvent.click(within(await screen.findByRole('listbox')).getByText('Cash from the till'));
    fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: '12.50' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: ' Cold tea ' } });
    fireEvent.click(screen.getByTestId('refund-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ amount: '12.50', method: 'CASH_DRAWER', reason: 'Cold tea' }, expect.anything());
  });

  it('offers only the till when no UPI payment came in, and Cancel leaves', async () => {
    const { onCancel } = mount(['CASH_DRAWER']);
    fireEvent.mouseDown(screen.getByLabelText('Refund to'));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Cash from the till']);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    fireEvent.click(screen.getByTestId('refund-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
