/** A plan's yearly price: whole rupees within the server's bounds. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PlanPriceForm } from '.';

const mount = () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  render(<PlanPriceForm pricePaise={499_900} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel, box: screen.getByLabelText(/Yearly price/) };
};
const submit = () => fireEvent.click(screen.getByTestId('plan-price-submit'));

describe('PlanPriceForm', () => {
  it('starts at today’s price and hands on the new one', async () => {
    const { onSubmit, box } = mount();
    expect(box).toHaveValue('4999');
    fireEvent.change(box, { target: { value: '1000000' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ price: '1000000' });
  });

  it.each(['', '0', '-5', '99.5', '1000001', 'free'])('refuses "%s"', async (value) => {
    const { onSubmit, box } = mount();
    fireEvent.change(box, { target: { value } });
    submit();
    expect(await screen.findByText('Enter a whole amount from 1 to 10,00,000')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes without saving', () => {
    const { onSubmit, onCancel } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
