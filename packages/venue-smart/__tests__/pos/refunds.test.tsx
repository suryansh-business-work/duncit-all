import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { order, payment, q, refund, serverError, staff } from './posFixtures';
import { choose, deskServer, inputsOf, mountDesk, openBill } from './deskServer';

afterEach(() => vi.restoreAllMocks());

const late = refund({ id: 'r-2', status: 'PROCESSED', amount_paise: 500, reason: 'Late' });

/** A paid bill of ₹40 with ₹10 already asked back. */
const paid = (over: Record<string, unknown> = {}) =>
  order({
    status: 'PAID',
    paid_paise: 4000,
    due_paise: 0,
    refund_requested_paise: 1000,
    payments: [payment()],
    refunds: [refund(), late],
    version: 3,
    ...over,
  });

async function openRefund() {
  await openBill();
  fireEvent.click(await screen.findByTestId('pos-refund-open'));
  return screen.findByTestId('refund-dialog');
}

describe('Refunds on a paid bill', () => {
  it('lists each refund with its state, and only the waiting one can be decided', async () => {
    mountDesk(deskServer(paid()));
    await openBill();
    const pending = await screen.findByTestId('pos-refund-r-1');
    expect(pending.textContent).toContain('₹10');
    expect(pending.textContent).toContain('Cash from the till · Cold tea');
    expect(within(pending).getByText('Waiting for approval')).toBeTruthy();
    expect(within(pending).getByTestId('pos-refund-approve-r-1')).toBeTruthy();
    const done = screen.getByTestId('pos-refund-r-2');
    expect(within(done).getByText('Refunded')).toBeTruthy();
    expect(within(done).queryByRole('button')).toBeNull();
  });

  it('asks for a refund up to what is left, to the till when no UPI came in, with one operation id', async () => {
    const server = deskServer(paid(), { WebPosRequestRefund: [paid({ refund_requested_paise: 2000, version: 4 })] });
    mountDesk(server);
    const dialog = await openRefund();
    expect(within(dialog).getByText('Up to ₹30 can be refunded.')).toBeTruthy();
    fireEvent.mouseDown(within(dialog).getByLabelText('Refund to'));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Cash from the till']);
    fireEvent.click(within(screen.getByRole('listbox')).getByText('Cash from the till'));
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '31' } });
    fireEvent.click(within(dialog).getByTestId('refund-submit'));
    expect(await within(dialog).findByText('That is more than ₹30')).toBeTruthy();
    expect(within(dialog).getByText('Write a reason')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '10' } });
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: '  Spilt tea  ' } });
    fireEvent.click(within(dialog).getByTestId('refund-submit'));
    expect(await screen.findByText('Refund asked for')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('refund-dialog')).toBeNull());
    const [input] = inputsOf(server, 'WebPosRequestRefund');
    expect(input).toMatchObject({ order_id: 'o-1', amount_paise: 1000, method: 'CASH_DRAWER', reason: 'Spilt tea' });
    expect(typeof input.client_op_id).toBe('string');
  });

  it('offers the guest UPI first when a UPI payment came in', async () => {
    const upiBill = paid({ payments: [payment({ method: 'UPI' })] });
    const server = deskServer(upiBill, { WebPosRequestRefund: [upiBill] });
    mountDesk(server);
    const dialog = await openRefund();
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '5' } });
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Wrong order' } });
    fireEvent.click(within(dialog).getByTestId('refund-submit'));
    await waitFor(() => expect(inputsOf(server, 'WebPosRequestRefund')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosRequestRefund')[0].method).toBe('ORIGINAL_UPI');
  });

  it('keeps the request open when the server refuses it, and Cancel closes it', async () => {
    mountDesk(deskServer(paid(), { WebPosRequestRefund: [serverError('POS_REFUND_EXCEEDS', 'Too much')] }));
    const dialog = await openRefund();
    await choose('Refund to', 'Cash from the till');
    fireEvent.change(within(dialog).getByLabelText('Amount (₹)'), { target: { value: '5' } });
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'Wrong order' } });
    fireEvent.click(within(dialog).getByTestId('refund-submit'));
    expect(await screen.findByText('That is more than can be refunded on this bill.')).toBeTruthy();
    expect(screen.getByTestId('refund-form')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('refund-cancel'));
    await waitFor(() => expect(screen.queryByTestId('refund-dialog')).toBeNull());
  });

  it('has nothing left to refund once everything paid was given back or asked for', async () => {
    mountDesk(deskServer(paid({ refunded_paise: 3000, refund_requested_paise: 1000 })));
    await openBill();
    expect(await screen.findByTestId('pos-refunds')).toBeTruthy();
    expect(screen.queryByTestId('pos-refund-open')).toBeNull();
  });

  it('shows no refund list on a paid bill that has none yet', async () => {
    mountDesk(deskServer(paid({ refunds: [], refund_requested_paise: 0 })));
    await openBill();
    expect(await screen.findByTestId('pos-refund-open')).toBeTruthy();
    expect(screen.queryByText('Refunds')).toBeNull();
  });

  it('approves a waiting refund as the owner, with no PIN asked', async () => {
    const server = deskServer(paid(), { WebPosApproveRefund: [paid({ refunds: [refund({ status: 'PROCESSED' }), late], version: 4 })] });
    mountDesk(server);
    await openBill();
    fireEvent.click(await screen.findByTestId('pos-refund-approve-r-1'));
    expect(await screen.findByText('Refund approved')).toBeTruthy();
    expect(inputsOf(server, 'WebPosApproveRefund')[0]).toEqual({ order_id: 'o-1', refund_id: 'r-1' });
  });

  it('asks for a manager PIN when the server wants one, and approves with it', async () => {
    const server = deskServer(paid(), { WebPosApproveRefund: [serverError('POS_APPROVAL_REQUIRED'), paid({ refunds: [refund({ status: 'PROCESSED' }), late], version: 4 })] });
    mountDesk(server, { extra: { WebPosStaff: q({ venueStaffMembers: [staff()] }) } });
    await openBill();
    fireEvent.click(await screen.findByTestId('pos-refund-approve-r-1'));
    const approval = await screen.findByTestId('approval-dialog');
    fireEvent.change(within(approval).getByTestId('approval-pin'), { target: { value: '2468' } });
    fireEvent.click(within(approval).getByTestId('approval-submit'));
    expect(await screen.findByText('Refund approved')).toBeTruthy();
    expect(inputsOf(server, 'WebPosApproveRefund')[1]).toEqual({ order_id: 'o-1', refund_id: 'r-1', approval: { staff_id: 's-1', pin: '2468' } });
  });

  it('says nothing changed when approving fails', async () => {
    mountDesk(deskServer(paid(), { WebPosApproveRefund: [serverError('POS_ORDER_CLOSED')] }));
    await openBill();
    fireEvent.click(await screen.findByTestId('pos-refund-approve-r-1'));
    expect(await screen.findByText('This bill is already paid or voided.')).toBeTruthy();
    expect(screen.queryByText('Refund approved')).toBeNull();
  });

  it('turns a refund down with a reason, and keeps the step open when that fails', async () => {
    const server = deskServer(paid(), {
      WebPosRejectRefund: [serverError('INTERNAL', 'Try later'), paid({ refunds: [refund({ status: 'REJECTED', reject_reason: 'Ate it all' }), late], version: 4 })],
    });
    mountDesk(server);
    await openBill();
    fireEvent.click(await screen.findByTestId('pos-refund-reject-r-1'));
    const dialog = await screen.findByTestId('refund-reject-dialog');
    // Turning a refund down is the destructive step, so it is outlined in red.
    expect(within(dialog).getByTestId('refund-reject-submit')).toHaveClass('MuiButton-outlined', 'MuiButton-colorError');
    fireEvent.click(within(dialog).getByTestId('refund-reject-submit'));
    expect(await within(dialog).findByText('Write a reason')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: ' Ate it all ' } });
    fireEvent.click(within(dialog).getByTestId('refund-reject-submit'));
    expect(await screen.findByText('Try later')).toBeTruthy();
    expect(screen.getByTestId('refund-reject-form')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('refund-reject-submit'));
    expect(await screen.findByText('Refund turned down')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('refund-reject-dialog')).toBeNull());
    expect(inputsOf(server, 'WebPosRejectRefund')[1]).toEqual({ order_id: 'o-1', refund_id: 'r-1', reason: 'Ate it all' });
    expect(within(screen.getByTestId('pos-refund-r-1')).getByText('Turned down')).toBeTruthy();
  });

  it('closes the turn-down step on Cancel without sending anything', async () => {
    const server = deskServer(paid());
    mountDesk(server);
    await openBill();
    fireEvent.click(await screen.findByTestId('pos-refund-reject-r-1'));
    fireEvent.click(within(await screen.findByTestId('refund-reject-dialog')).getByTestId('refund-reject-cancel'));
    await waitFor(() => expect(screen.queryByTestId('refund-reject-dialog')).toBeNull());
    expect(inputsOf(server, 'WebPosRejectRefund')).toHaveLength(0);
  });
});
