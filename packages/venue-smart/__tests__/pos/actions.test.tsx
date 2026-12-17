import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { kot, m, order, serverError } from './posFixtures';
import { choose, deskServer, inputsOf, more, mountDesk, openBill } from './deskServer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('The bill actions', () => {
  it('holds a bill and resumes it', async () => {
    const server = deskServer(order(), { WebPosHold: [order({ status: 'HELD', version: 2 })], WebPosResume: [order({ status: 'OPEN', version: 3 })] });
    mountDesk(server);
    await openBill();
    fireEvent.click(screen.getByTestId('pos-hold'));
    expect(await screen.findByText('Bill held')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('pos-bill-status').textContent).toBe('Held'));
    fireEvent.click(screen.getByTestId('pos-resume'));
    expect(await screen.findByText('Bill resumed')).toBeTruthy();
    expect(inputsOf(server, 'WebPosHold')[0]).toMatchObject({ order_id: 'o-1' });
    expect(inputsOf(server, 'WebPosResume')[0]).toMatchObject({ order_id: 'o-1' });
  });

  it('says nothing changed when holding fails', async () => {
    mountDesk(deskServer(order(), { WebPosHold: [serverError('POS_ORDER_CLOSED')] }));
    await openBill();
    fireEvent.click(screen.getByTestId('pos-hold'));
    expect(await screen.findByText('This bill is already paid or voided.')).toBeTruthy();
    expect(screen.getByTestId('pos-bill-status').textContent).toBe('Open');
  });

  it('sends new items to the kitchen, and says when everything is already there', async () => {
    let fresh = true;
    const server = deskServer();
    mountDesk(server, {
      extra: {
        WebPosSendKot: () => {
          const answer = m({ sendVenuePosKot: { order: server.bill, kots: [kot()], new_kot_ids: fresh ? ['k-1'] : [] } });
          fresh = false;
          return answer;
        },
      },
    });
    await openBill();
    fireEvent.click(screen.getByTestId('pos-send-kot'));
    const toast = await screen.findByRole('alert');
    expect(toast.textContent).toBe('Sent to kitchen');
    fireEvent.click(screen.getByTestId('pos-send-kot'));
    expect(await screen.findByText('Everything is already in the kitchen.')).toBeTruthy();
  });

  it('shows a refused kitchen send', async () => {
    mountDesk(deskServer(), { extra: { WebPosSendKot: serverError('POS_SHIFT_REQUIRED') } });
    await openBill();
    fireEvent.click(screen.getByTestId('pos-send-kot'));
    expect(await screen.findByText('Open the till first.')).toBeTruthy();
  });

  it('applies an amount discount with its reason, previewing what it takes off', async () => {
    const server = deskServer(order({ subtotal_paise: 40000 }), { WebPosDiscount: [order({ subtotal_paise: 40000, discount_paise: 5000, total_paise: 35000, version: 2 })] });
    mountDesk(server);
    await openBill();
    await more('Discount');
    const dialog = await screen.findByTestId('discount-dialog');
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '50' } });
    expect(within(dialog).getByTestId('discount-preview').textContent).toContain('50');
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: ' Regular guest ' } });
    fireEvent.click(within(dialog).getByTestId('discount-submit'));
    expect(await screen.findByText('Discount applied')).toBeTruthy();
    expect(inputsOf(server, 'WebPosDiscount')[0]).toMatchObject({ order_id: 'o-1', kind: 'AMOUNT', value: 5000, reason: 'Regular guest' });
    expect(screen.getByTestId('pos-total-discount').textContent).toContain('− ');
    await waitFor(() => expect(screen.queryByTestId('discount-form')).toBeNull());
  });

  it('keeps the discount open when the server refuses it, and Cancel closes it', async () => {
    mountDesk(deskServer(order(), { WebPosDiscount: [serverError('BAD_USER_INPUT', 'Coupon expired')] }));
    await openBill();
    await more('Discount');
    const dialog = await screen.findByTestId('discount-dialog');
    await choose('Discount type', 'Coupon');
    fireEvent.change(within(dialog).getByLabelText('Coupon code'), { target: { value: 'chai10' } });
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Promo' } });
    fireEvent.click(within(dialog).getByTestId('discount-submit'));
    expect(await screen.findByText('Coupon expired')).toBeTruthy();
    expect(screen.getByTestId('discount-form')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('discount-cancel'));
    await waitFor(() => expect(screen.queryByTestId('discount-form')).toBeNull());
  });

  it('voids a bill nothing was paid on, with a reason, and clears the desk', async () => {
    const server = deskServer(order(), { WebPosVoid: [order({ status: 'VOID', version: 2 })] });
    mountDesk(server);
    await openBill();
    await more('Void bill');
    const dialog = await screen.findByTestId('void-dialog');
    fireEvent.click(within(dialog).getByTestId('void-submit'));
    expect(await within(dialog).findByText('Write a reason')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: ' Guest left ' } });
    fireEvent.click(within(dialog).getByTestId('void-submit'));
    expect(await screen.findByText('Bill voided')).toBeTruthy();
    expect(await screen.findByTestId('pos-new-bill')).toBeTruthy();
    expect(inputsOf(server, 'WebPosVoid')[0]).toMatchObject({ order_id: 'o-1', reason: 'Guest left' });
  });

  it('keeps the void step open when it fails', async () => {
    mountDesk(deskServer(order(), { WebPosVoid: [serverError('POS_ORDER_CLOSED')] }));
    await openBill();
    await more('Void bill');
    fireEvent.change(within(await screen.findByTestId('void-dialog')).getByLabelText('Reason'), { target: { value: 'Mistake' } });
    fireEvent.click(screen.getByTestId('void-submit'));
    expect(await screen.findByText('This bill is already paid or voided.')).toBeTruthy();
    expect(screen.getByTestId('void-form')).toBeTruthy();
  });

  it('hides Void once money came in, and Discount and Move table while they are switched off', async () => {
    mountDesk(deskServer(order({ paid_paise: 1000, due_paise: 3000 })), { flags: [VENUE_SMART_FLAGS.POS] });
    await openBill();
    fireEvent.click(screen.getByRole('button', { name: 'More for this bill' }));
    const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
    expect(items).toEqual(['Merge another bill in']);
    expect(screen.queryByTestId('pos-refunds')).toBeNull();
  });

  it('shows a paid bill without its actions or the amount to pay', async () => {
    mountDesk(deskServer(order({ status: 'PAID', paid_paise: 4000, due_paise: 0, refunded_paise: 1000 })), { flags: [VENUE_SMART_FLAGS.POS] });
    const bill = await openBill();
    expect(within(bill).getByTestId('pos-bill-status').textContent).toBe('Paid');
    expect(within(bill).queryByTestId('pos-bill-actions')).toBeNull();
    expect(within(bill).queryByTestId('pos-due')).toBeNull();
    expect(within(bill).getByTestId('pos-total-refunded')).toBeTruthy();
    expect(within(bill).queryByRole('button', { name: 'One more Masala chai' })).toBeNull();
  });

  it('names the table a bill sits at', async () => {
    mountDesk(deskServer(order({ table_id: 't-4', table_label: 'T4' })));
    const bill = await openBill();
    expect(within(bill).getByText('Table T4')).toBeTruthy();
  });
});
