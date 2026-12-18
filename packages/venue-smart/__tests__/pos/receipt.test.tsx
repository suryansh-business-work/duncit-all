import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { line, m, order, payment, q, register } from './posFixtures';
import { deskServer, mountDesk, openBill, type DeskServer } from './deskServer';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const paidBill = order({ status: 'PAID', paid_paise: 4000, due_paise: 0, version: 2, payments: [payment()] });

const cashAnswer = (server: DeskServer) => () => {
  server.bill = paidBill;
  return m({ recordVenuePosCashPayment: { order: paidBill, payment: payment() } });
};

async function payInCash() {
  fireEvent.click(screen.getByTestId('pos-pay'));
  const dialog = await screen.findByTestId('pay-dialog');
  fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '40' } });
  fireEvent.click(within(dialog).getByTestId('pay-submit'));
}

describe('The receipt', () => {
  it('shows the venue, the bill and the server totals, prints only on request and closes', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    mountDesk(deskServer());
    await openBill();
    fireEvent.click(screen.getByTestId('pos-receipt-button'));
    const dialog = await screen.findByTestId('receipt-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Receipt · bill B-101' })).toBeTruthy();
    const receipt = within(dialog).getByTestId('pos-receipt');
    expect(within(receipt).getByText('Blue Kettle')).toBeTruthy();
    expect(within(receipt).getByText('Koregaon Park')).toBeTruthy();
    expect(within(receipt).getByText('Register: Front counter')).toBeTruthy();
    expect(within(receipt).getByText('Bill B-101')).toBeTruthy();
    expect(within(receipt).getByText(`Time: ${formatDateTime('2026-12-17T09:30:00.000Z')}`)).toBeTruthy();
    expect(within(receipt).getByTestId('pos-receipt-line-l-1').textContent).toBe('2 × Masala chai₹40');
    expect(within(receipt).getByTestId('receipt-total').textContent).toBe('₹40');
    expect(within(receipt).queryByTestId('pos-receipt-payments')).toBeNull();
    expect(print).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId('receipt-print'));
    expect(print).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByTestId('receipt-close'));
    await waitFor(() => expect(screen.queryByTestId('receipt-dialog')).toBeNull());
  });

  it('leaves out voided items and unconfirmed payments, and prints the time it was paid', async () => {
    const bill = paidBill;
    const full = order({
      ...bill,
      paid_at: '2026-12-17T11:00:00.000Z',
      receipt: { venue_name: 'Blue Kettle', venue_area: null, register_name: 'Front counter', currency_symbol: '₹' },
      lines: [
        line({ id: 'l-2', name: 'Cold coffee', size: 'Large', modifiers: [{ group: 'Milk', name: 'Oat', price_paise: 3000 }], note: 'No ice', qty: 1, line_paise: 4000 }),
        line({ id: 'l-3', name: 'Samosa', voided: true }),
      ],
      payments: [payment({ id: 'p-2', method: 'UPI', status: 'FAILED', amount_paise: 4000 }), payment({ id: 'p-3', method: 'CARD', amount_paise: 4000 })],
    });
    mountDesk(deskServer(full));
    await openBill();
    fireEvent.click(screen.getByTestId('pos-receipt-button'));
    const receipt = await screen.findByTestId('pos-receipt');
    expect(within(receipt).queryByText('Koregaon Park')).toBeNull();
    expect(within(receipt).getByText(`Time: ${formatDateTime('2026-12-17T11:00:00.000Z')}`)).toBeTruthy();
    expect(within(receipt).getByText('Large · Oat · No ice')).toBeTruthy();
    expect(within(receipt).queryByTestId('pos-receipt-line-l-3')).toBeNull();
    const paid = within(receipt).getByTestId('pos-receipt-payments');
    expect(paid.textContent).toBe('Paid byCard₹40');
  });

  it('prints without the venue heading when the server sent no receipt details', async () => {
    mountDesk(deskServer(order({ receipt: null })));
    await openBill();
    fireEvent.click(screen.getByTestId('pos-receipt-button'));
    const receipt = await screen.findByTestId('pos-receipt');
    expect(within(receipt).queryByText('Blue Kettle')).toBeNull();
    expect(within(receipt).getByText('Bill B-101')).toBeTruthy();
  });

  it('offers the receipt once a payment settles the bill', async () => {
    const server = deskServer();
    mountDesk(server, { extra: { WebPosCash: cashAnswer(server) } });
    await openBill();
    await payInCash();
    const pay = await screen.findByTestId('pay-dialog');
    expect(await within(pay).findByText('Paid in full')).toBeTruthy();
    fireEvent.click(within(pay).getByTestId('pay-receipt'));
    expect(await screen.findByTestId('receipt-dialog')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('pay-dialog')).toBeNull());
  });

  it('shows the receipt straight after the payment when the register prints after each payment', async () => {
    const server = deskServer();
    const printing = register({ settings: { manager_approval: true, print_receipt_after_payment: true, barcode_scanner: false, receipt_printer: null, card_terminal: null } });
    mountDesk(server, { extra: { WebPosCash: cashAnswer(server), WebPosRegisters: q({ venueRegisters: [printing] }) } });
    await openBill();
    await payInCash();
    const dialog = await screen.findByTestId('receipt-dialog');
    expect(screen.queryByTestId('pay-dialog')).toBeNull();
    expect(within(dialog).getByTestId('pos-receipt-payments').textContent).toContain('Cash');
    fireEvent.click(within(dialog).getByTestId('receipt-close'));
    await waitFor(() => expect(screen.queryByTestId('receipt-dialog')).toBeNull());
    expect(screen.queryByTestId('pay-dialog')).toBeNull();
  });

  it('has no receipt for a voided bill', async () => {
    mountDesk(deskServer(order({ status: 'VOID' })));
    await openBill();
    expect(screen.queryByTestId('pos-receipt-button')).toBeNull();
  });
});
