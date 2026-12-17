/** The discount step on its own: the three kinds, what each refuses, the preview from the shared POS math, and the input the server takes. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import DiscountForm from './discount.form';
import { discountPreview, toDiscountInput, type DiscountValues } from './discount.types';

const mount = (subtotalPaise = 40000) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<DiscountForm subtotalPaise={subtotalPaise} symbol="₹" onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

const kind = async (label: string) => {
  fireEvent.mouseDown(screen.getByLabelText('Discount type'));
  fireEvent.click(within(await screen.findByRole('listbox')).getByText(label));
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const apply = () => fireEvent.click(screen.getByTestId('discount-submit'));

describe('DiscountForm', () => {
  it('takes an amount up to the subtotal, previewing what it takes off', async () => {
    const { onSubmit } = mount();
    type('Amount (₹)', '0');
    apply();
    expect(await screen.findByText('Enter an amount like 250 or 250.50')).toBeTruthy();
    expect(screen.getByText('Write a reason')).toBeTruthy();
    type('Amount (₹)', '401');
    apply();
    expect(await screen.findByText('That is more than ₹400')).toBeTruthy();
    type('Amount (₹)', '50');
    expect(screen.getByTestId('discount-preview').textContent).toBe('Takes off ₹50');
    type('Reason', ' Regular ');
    apply();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('takes a percent from 1 to 100 and previews it', async () => {
    const { onSubmit } = mount();
    await kind('Percent');
    type('Percent', '120');
    type('Reason', 'Staff meal');
    apply();
    expect(await screen.findByText('Enter a percent from 1 to 100')).toBeTruthy();
    expect(screen.getByTestId('discount-preview').textContent).toBe('');
    type('Percent', '12.5');
    expect(screen.getByTestId('discount-preview').textContent).toBe('Takes off ₹50');
    apply();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('takes a coupon code the server prices, with no preview', async () => {
    const { onSubmit, onCancel } = mount();
    await kind('Coupon');
    type('Reason', 'Promo');
    apply();
    expect(await screen.findByText('Enter the coupon code')).toBeTruthy();
    type('Coupon code', 'chai10');
    expect(screen.getByTestId('discount-preview').textContent).toBe('');
    apply();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByTestId('discount-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('hands the server paise for an amount, a percent for a percent and the code for a coupon', () => {
    const base: DiscountValues = { kind: 'AMOUNT', value: '50.5', coupon_code: '', reason: ' Why ' };
    expect(toDiscountInput(base)).toEqual({ kind: 'AMOUNT', value: 5050, reason: 'Why' });
    expect(toDiscountInput({ ...base, kind: 'PERCENT', value: '12.5' })).toEqual({ kind: 'PERCENT', value: 12.5, reason: 'Why' });
    expect(toDiscountInput({ ...base, kind: 'COUPON', coupon_code: ' chai10 ' })).toEqual({ kind: 'COUPON', coupon_code: 'CHAI10', reason: 'Why' });
    expect(discountPreview({ kind: 'AMOUNT', value: 'x' }, 1000)).toBeNull();
  });

  it('never sends a value it cannot read as anything but zero, which the server refuses', () => {
    const base: DiscountValues = { kind: 'AMOUNT', value: 'ten', coupon_code: '', reason: 'Why' };
    expect(toDiscountInput(base)).toEqual({ kind: 'AMOUNT', value: 0, reason: 'Why' });
    expect(toDiscountInput({ ...base, kind: 'PERCENT' })).toEqual({ kind: 'PERCENT', value: 0, reason: 'Why' });
  });
});
