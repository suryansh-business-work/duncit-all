import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { order, payment, serverError } from './posFixtures';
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
