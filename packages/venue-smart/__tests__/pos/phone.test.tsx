import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { asPhone } from '../common/phoneWidth';
import { ALL_POS_FLAGS, counterReads, mountSmart, order, payment, posTool, q, register } from './posFixtures';
import { deskServer, mountDesk, openBill } from './deskServer';

beforeEach(asPhone);
afterEach(() => vi.unstubAllGlobals());

describe('Counter POS on a phone', () => {
  it('switches the till with chips and lists the opening checks with their state', async () => {
    const closed = register({ open_shift_id: null, settings: { manager_approval: true, print_receipt_after_payment: false, barcode_scanner: false, receipt_printer: { type: 'NETWORK', width: 80, name: 'Epson' }, card_terminal: { label: 'Pine', paired: false } } });
    mountSmart(posTool(), {
      flags: [...ALL_POS_FLAGS, VENUE_SMART_FLAGS.DEVICES],
      answers: {
        ...counterReads([closed, register({ id: 'reg-2', name: 'Bar counter', open_shift_id: null })]),
        VenueSmartDevices: q({ venueDevices: { management: [], local_ai: [] } }),
      },
    });
    const front = await screen.findByTestId('pos-register-chip-reg-1');
    expect(front.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByTestId('pos-register-select')).toBeNull();
    const checks = await screen.findByTestId('pos-open-checks');
    expect(within(checks).getByTestId('pos-open-check-printer').textContent).toContain('Epson · Set up');
    expect(within(checks).getByTestId('pos-open-check-card').textContent).toContain('Pine · Not connected');
    fireEvent.click(screen.getByTestId('pos-register-chip-reg-2'));
    await waitFor(() => expect(screen.getByTestId('pos-register-chip-reg-2').getAttribute('aria-pressed')).toBe('true'));
  });

  it('draws Close shift after the counter, not in the register bar', async () => {
    mountSmart(posTool(), { flags: ALL_POS_FLAGS, answers: counterReads() });
    const close = await screen.findByTestId('pos-close-till');
    const bar = screen.getByTestId('pos-register-bar');
    expect(screen.getAllByTestId('pos-close-till')).toHaveLength(1);
    expect(bar.contains(close)).toBe(false);
    expect(bar.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('The receipt on a phone', () => {
  const paidBill = order({ status: 'PAID', paid_paise: 4000, due_paise: 0, payments: [payment({ change_paise: 1000 }), payment({ id: 'p-2', method: 'UPI' })] });

  it('opens on what came in and shows the change given', async () => {
    mountDesk(deskServer(paidBill));
    await openBill();
    fireEvent.click(screen.getByTestId('pos-receipt-button'));
    const dialog = await screen.findByTestId('receipt-dialog');
    expect(within(dialog).getByTestId('pos-receipt-received').textContent).toBe('₹40 received');
    expect(within(dialog).getByTestId('pos-receipt-payments').textContent).toBe('Paid byCash₹40Change given ₹10UPI₹40');
    fireEvent.click(within(dialog).getByTestId('receipt-close'));
    await waitFor(() => expect(screen.queryByTestId('receipt-dialog')).toBeNull());
  });

  it('claims nothing was received on a bill still open', async () => {
    mountDesk(deskServer());
    await openBill();
    fireEvent.click(screen.getByTestId('pos-receipt-button'));
    const dialog = await screen.findByTestId('receipt-dialog');
    expect(within(dialog).queryByTestId('pos-receipt-received')).toBeNull();
  });
});
