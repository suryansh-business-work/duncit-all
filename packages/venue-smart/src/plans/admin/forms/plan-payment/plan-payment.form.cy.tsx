/** Money taken outside Razorpay: the whole bill to the paisa, with a reference, or nothing is saved. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PlanPaymentForm, makePlanPaymentSchema } from '.';

const mount = () => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  render(<PlanPaymentForm totalPaise={1_179_882} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByTestId('plan-payment-submit'));

describe('PlanPaymentForm', () => {
  it('hands on how it was paid, the bill and a tidy reference and note', async () => {
    const { onSubmit } = mount();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'How it was paid' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Cheque' }));
    type(/Amount received/, '11798.82');
    type(/Reference number/, '  CHQ-001 ');
    type(/Note/, ' Handed over at the venue ');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ method: 'CHEQUE', amount: '11798.82', reference: 'CHQ-001', note: 'Handed over at the venue' });
  });

  it.each(['', '11798', '11798.83', 'abc'])('refuses "%s": only the whole bill starts a plan', async (amount) => {
    const { onSubmit } = mount();
    type(/Amount received/, amount);
    type(/Reference number/, 'UTR-1');
    submit();
    expect(await screen.findByText('The amount must be ₹11,798.82')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for a reference', async () => {
    const { onSubmit } = mount();
    type(/Amount received/, '11798.82');
    type(/Reference number/, ' a ');
    submit();
    expect(await screen.findByText('Enter 3 to 60 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers no Razorpay: those payments arrive on their own', async () => {
    mount();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'How it was paid' }));
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual(['Bank transfer', 'UPI', 'Cash', 'Cheque']);
  });

  it('closes without saving', () => {
    const { onSubmit, onCancel } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('stops a reference or a note that is too long', () => {
    const schema = makePlanPaymentSchema((key) => key, 100, String);
    const good = { method: 'UPI', amount: '1', reference: 'abc', note: '' };
    expect(schema.safeParse(good).success).toBe(true);
    expect(schema.safeParse({ ...good, reference: 'x'.repeat(61) }).error?.issues[0].message).toBe('venuePlans.console.referenceInvalid');
    expect(schema.safeParse({ ...good, note: 'x'.repeat(501) }).error?.issues[0].message).toBe('venuePlans.console.noteInvalid');
  });
});
