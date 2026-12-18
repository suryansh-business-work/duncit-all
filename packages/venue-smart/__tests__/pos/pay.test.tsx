import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { line, order, payment, serverError } from './posFixtures';
import { deskServer, inputsOf, mountDesk, openPay, paidBill, paymentAnswer } from './deskServer';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
});


describe('Taking cash', () => {
  it('shows the change while typing, records the cash in paise, then says paid in full until Done', async () => {
    const server = deskServer();
    mountDesk(server, { extra: { WebPosCash: paymentAnswer(server, 'recordVenuePosCashPayment', paidBill, payment({ change_paise: 1000 })) } });
    const dialog = await openPay();
    expect(within(dialog).getByText('Take payment · ₹40 to pay')).toBeTruthy();
    expect((within(dialog).getByLabelText('Amount (₹)') as HTMLInputElement).value).toBe('40');
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '30' } });
    expect(within(dialog).getByTestId('pay-change').textContent).toBe('');
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('The cash received is less than the amount')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '50' } });
    expect(within(dialog).getByTestId('pay-change').textContent).toBe('Give back ₹10');
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText('Payment recorded. Give back ₹10.')).toBeTruthy();
    expect(inputsOf(server, 'WebPosCash')[0]).toMatchObject({ order_id: 'o-1', amount_paise: 4000, tendered_paise: 5000 });
    expect(await within(dialog).findByText('Paid in full')).toBeTruthy();
    expect(screen.getByTestId('pos-bill-status').textContent).toBe('Paid');
    fireEvent.click(within(dialog).getByTestId('pay-done'));
    await waitFor(() => expect(screen.queryByTestId('pay-dialog')).toBeNull());
  });

  it('records exact cash without change, and a part payment leaves the rest to pay', async () => {
    const server = deskServer();
    const part = order({ paid_paise: 1500, due_paise: 2500, version: 2 });
    mountDesk(server, { extra: { WebPosCash: paymentAnswer(server, 'recordVenuePosCashPayment', part, null) } });
    const dialog = await openPay();
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '15' } });
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '15' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText('Payment recorded')).toBeTruthy();
    expect(await within(dialog).findByText('Take payment · ₹25 to pay')).toBeTruthy();
    expect((within(dialog).getByLabelText('Amount (₹)') as HTMLInputElement).value).toBe('25');
  });

  it('refuses more than the bill needs and cash that is not money', async () => {
    mountDesk(deskServer());
    const dialog = await openPay();
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '41' } });
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: 'fifty' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('That is more than ₹40')).toBeTruthy();
    expect(within(dialog).getByText('Enter an amount like 250 or 250.50')).toBeTruthy();
  });

  it('retries a dropped cash payment with the same operation id, so it is never taken twice', async () => {
    const server = deskServer();
    let calls = 0;
    mountDesk(server, {
      extra: {
        WebPosCash: (variables) => {
          calls += 1;
          return calls === 1 ? serverError('INTERNAL', 'Network hiccup') : paymentAnswer(server, 'recordVenuePosCashPayment', paidBill, payment())(variables);
        },
      },
    });
    const dialog = await openPay();
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '40' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText('Network hiccup')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('Paid in full')).toBeTruthy();
    const [first, second] = inputsOf(server, 'WebPosCash');
    expect(second.client_op_id).toBe(first.client_op_id);
  });

  it('offers cash alone when UPI and card are switched off', async () => {
    mountDesk(deskServer(), { flags: [VENUE_SMART_FLAGS.POS] });
    const dialog = await openPay();
    expect(within(dialog).queryByRole('group', { name: 'Payment method' })).toBeNull();
    expect(within(dialog).getByTestId('pay-cash-form')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('pay-cancel'));
    await waitFor(() => expect(screen.queryByTestId('pay-dialog')).toBeNull());
  });
});

describe('Splitting the bill', () => {
  const two = { lines: [line(), line({ id: 'l-2', name: 'Cold coffee', dish_id: 'd-coffee', qty: 1, line_paise: 12000 })], subtotal_paise: 16000, total_paise: 16000 };
  const amountBox = (dialog: HTMLElement) => within(dialog).getByLabelText('Amount (₹)') as HTMLInputElement;

  it('opens on one equal share, and starts the next guest from all that is left', async () => {
    const server = deskServer();
    mountDesk(server, { extra: { WebPosCash: paymentAnswer(server, 'recordVenuePosCashPayment', order({ paid_paise: 2000, due_paise: 2000, version: 2 }), null) } });
    const dialog = await openPay();
    expect(within(dialog).getByTestId('pay-split-all').getAttribute('aria-pressed')).toBe('true');
    expect(within(dialog).queryByTestId('pay-split-items')).toBeNull();
    fireEvent.click(within(dialog).getByText('1 of 2 · ₹20'));
    fireEvent.click(within(dialog).getByText('1 of 2 · ₹20'));
    expect(amountBox(dialog).value).toBe('20');
    expect(amountBox(dialog).readOnly).toBe(false);
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '20' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('Take payment · ₹20 to pay')).toBeTruthy();
    const [sent] = inputsOf(server, 'WebPosCash');
    expect(sent).toMatchObject({ amount_paise: 2000 });
    expect(sent.line_ids).toBeUndefined();
    expect(within(dialog).getByTestId('pay-split-all').getAttribute('aria-pressed')).toBe('true');
    expect(amountBox(dialog).value).toBe('20');
  });

  it('asks this guest for the items they had, records which, and keeps them from the next guest', async () => {
    const server = deskServer(order({ ...two, due_paise: 16000 }));
    const after = order({ ...two, paid_paise: 12000, due_paise: 4000, version: 2, payments: [payment({ method: 'CARD', amount_paise: 12000, line_ids: ['l-2'] })] });
    mountDesk(server, { extra: { WebPosCard: paymentAnswer(server, 'recordVenuePosCardPayment', after, null) } });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-split-items'));
    expect(within(dialog).getByText('Pick at least one item.')).toBeTruthy();
    expect(within(dialog).queryByTestId('pay-submit')).toBeNull();
    const coffee = () => within(dialog).getByRole('checkbox', { name: /Cold coffee/ });
    fireEvent.click(coffee());
    fireEvent.click(coffee());
    expect(within(dialog).queryByTestId('pay-submit')).toBeNull();
    fireEvent.click(coffee());
    fireEvent.click(within(dialog).getByTestId('pay-method-CARD'));
    expect(amountBox(dialog).value).toBe('120');
    expect(amountBox(dialog).readOnly).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Slip reference'), { target: { value: 'RRN 1' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('Take payment · ₹40 to pay')).toBeTruthy();
    expect(inputsOf(server, 'WebPosCard')[0]).toMatchObject({ amount_paise: 12000, line_ids: ['l-2'] });

    fireEvent.click(within(dialog).getByTestId('pay-split-items'));
    const taken = within(dialog).getByRole('checkbox', { name: '1 × Cold coffee · In another payment' }) as HTMLInputElement;
    expect(taken.disabled).toBe(true);
    expect(taken.checked).toBe(false);
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Masala chai/ }));
    expect(amountBox(dialog).value).toBe('40');
  });
});

describe('Recording a card', () => {
  it('only records the card with the slip reference, never charging it', async () => {
    const server = deskServer();
    mountDesk(server, { extra: { WebPosCard: paymentAnswer(server, 'recordVenuePosCardPayment', paidBill, payment({ method: 'CARD' })) } });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-CARD'));
    fireEvent.click(within(dialog).getByTestId('pay-method-CARD'));
    expect(within(dialog).getByText('Swipe on your own card machine first. This only records the payment.')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('Type the reference on the card slip')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Slip reference'), { target: { value: 'x'.repeat(41) } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await within(dialog).findByText('Keep it under 40 characters')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Slip reference'), { target: { value: '  RRN 4471  ' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText('Payment recorded')).toBeTruthy();
    expect(inputsOf(server, 'WebPosCard')[0]).toMatchObject({ order_id: 'o-1', amount_paise: 4000, card_reference: 'RRN 4471' });
  });

  it('keeps the card form when recording fails', async () => {
    mountDesk(deskServer(), { extra: { WebPosCard: serverError('POS_OVERPAYMENT') } });
    const dialog = await openPay();
    fireEvent.click(within(dialog).getByTestId('pay-method-CARD'));
    fireEvent.change(within(dialog).getByLabelText('Slip reference'), { target: { value: 'RRN 1' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText('That is more than the bill still needs.')).toBeTruthy();
    expect(within(dialog).getByTestId('pay-card-form')).toBeTruthy();
  });
});
