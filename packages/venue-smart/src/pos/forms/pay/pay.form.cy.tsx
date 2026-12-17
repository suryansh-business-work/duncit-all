/** One payment on its own: the amount up to what is due, cash with its change, and a card only recorded with its slip reference. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PayForm from './pay.form';
import type { PayMethod } from './pay.types';
import { changePreview, payMethods } from './pay.types';

const mount = (method: PayMethod) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<PayForm method={method} duePaise={4000} symbol="₹" onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('PayForm', () => {
  it('opens on the whole amount due, wants the cash to cover it, and shows the change', async () => {
    const { onSubmit } = mount('CASH');
    expect((screen.getByLabelText('Amount (₹)') as HTMLInputElement).value).toBe('40');
    fireEvent.click(screen.getByTestId('pay-submit'));
    expect(await screen.findByText('Enter an amount like 250 or 250.50')).toBeTruthy();
    type('Cash received (₹)', '30');
    fireEvent.click(screen.getByTestId('pay-submit'));
    expect(await screen.findByText('The cash received is less than the amount')).toBeTruthy();
    type('Amount (₹)', 'x');
    expect(screen.getByTestId('pay-change').textContent).toBe('');
    type('Amount (₹)', '40');
    type('Cash received (₹)', '100');
    expect(screen.getByTestId('pay-change').textContent).toBe('Give back ₹60');
    fireEvent.click(screen.getByTestId('pay-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('pay-submit').textContent).toBe('Record cash');
  });

  it('records a card only with the slip reference, within its bound', async () => {
    const { onSubmit } = mount('CARD');
    expect(screen.getByText('Swipe on your own card machine first. This only records the payment.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pay-submit'));
    expect(await screen.findByText('Type the reference on the card slip')).toBeTruthy();
    type('Slip reference', 'x'.repeat(41));
    fireEvent.click(screen.getByTestId('pay-submit'));
    expect(await screen.findByText('Keep it under 40 characters')).toBeTruthy();
    type('Slip reference', ' 004512 ');
    fireEvent.click(screen.getByTestId('pay-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ amount: '40', tendered: '', card_reference: '004512' }, expect.anything());
  });

  it('starts a UPI QR for the amount alone, and Cancel leaves', async () => {
    const { onSubmit, onCancel } = mount('UPI');
    expect(screen.queryByLabelText('Cash received (₹)')).toBeNull();
    expect(screen.getByTestId('pay-submit').textContent).toBe('Show UPI QR');
    fireEvent.click(screen.getByTestId('pay-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByTestId('pay-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('offers cash always and UPI and card by their switches; change only once the cash covers it', () => {
    expect(payMethods(() => false)).toEqual(['CASH']);
    expect(payMethods(() => true)).toEqual(['CASH', 'UPI', 'CARD']);
    expect(changePreview('40', '30')).toBeNull();
    expect(changePreview('40', '')).toBeNull();
    expect(changePreview('40', '40')).toBe(0);
  });
});
