import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { line, order, q, serverError, staff } from './posFixtures';
import { deskServer, inputsOf, mountDesk, openBill } from './deskServer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const sentLine = line({ id: 'l-2', name: 'Cold coffee', dish_id: 'd-coffee', size: 'Large', modifiers: [{ group: 'Milk', name: 'Oat', price_paise: 3000 }], note: 'No ice', qty: 1, line_paise: 18000, kot_id: 'k-1', sent: true });

describe('Voiding a line the kitchen has, with a manager approval', () => {
  const managers = [
    staff(),
    staff({ id: 's-2', name: 'Cashier Meena', role: 'CASHIER' }),
    staff({ id: 's-3', name: 'Locked Lata', pin_locked_until: '2099-01-01T00:00:00.000Z' }),
    staff({ id: 's-4', name: 'Off Om', active: false }),
    staff({ id: 's-5', name: 'No PIN Nikhil', pin_set: false }),
  ];

  it('asks for a manager PIN when the server wants one, keeps the step open on a wrong PIN, then resends with the same operation id', async () => {
    const server = deskServer(order({ lines: [line(), sentLine] }), {
      WebPosUpdateLines: [serverError('POS_APPROVAL_REQUIRED'), serverError('POS_PIN_INVALID')],
    });
    mountDesk(server, { extra: { WebPosStaff: q({ venueStaffMembers: managers }) } });
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'Void Cold coffee' }));
    const confirm = await screen.findByRole('dialog', { name: 'Void Cold coffee' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Void item' }));

    const approval = await screen.findByTestId('approval-dialog');
    expect(within(approval).getByText('A manager types their PIN to approve this.')).toBeTruthy();
    fireEvent.mouseDown(within(approval).getByLabelText('Manager'));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(['Ravi Kumar']);
    fireEvent.click(within(listbox).getByText('Ravi Kumar'));
    fireEvent.change(within(approval).getByTestId('approval-pin'), { target: { value: '1111' } });
    fireEvent.click(within(approval).getByTestId('approval-submit'));
    expect(await within(approval).findByText('That PIN is not right.')).toBeTruthy();
    expect((within(approval).getByTestId('approval-pin') as HTMLInputElement).value).toBe('');

    fireEvent.change(within(approval).getByTestId('approval-pin'), { target: { value: '2468' } });
    fireEvent.click(within(approval).getByTestId('approval-submit'));
    await waitFor(() => expect(screen.queryByTestId('approval-dialog')).toBeNull());

    const sends = inputsOf(server, 'WebPosUpdateLines');
    expect(sends).toHaveLength(3);
    expect(sends[0]).toMatchObject({ void_line_ids: ['l-2'], lines: [{ line_id: 'l-1', qty: 2 }] });
    expect(sends[0].approval).toBeUndefined();
    expect(sends[2].approval).toEqual({ staff_id: 's-1', pin: '2468' });
    expect(new Set(sends.map((input) => input.client_op_id)).size).toBe(1);
  });

  it('drops the step on Cancel and sends nothing more', async () => {
    const server = deskServer(order({ lines: [sentLine] }), { WebPosUpdateLines: [serverError('POS_APPROVAL_REQUIRED')] });
    mountDesk(server, { extra: { WebPosStaff: q({ venueStaffMembers: [staff()] }) } });
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'Void Cold coffee' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Void Cold coffee' })).getByRole('button', { name: 'Void item' }));
    fireEvent.click(await screen.findByTestId('approval-cancel'));
    await waitFor(() => expect(screen.queryByTestId('approval-dialog')).toBeNull());
    expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(1);
    await waitFor(() => expect((within(bill).getByRole('button', { name: 'Void Cold coffee' }) as HTMLButtonElement).disabled).toBe(false));
  });

  it('keeps the line when the owner changes their mind at the confirm step', async () => {
    const server = deskServer(order({ lines: [sentLine] }));
    mountDesk(server);
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'Void Cold coffee' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Void Cold coffee' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(0);
  });

  it('says when no manager has a PIN to approve with', async () => {
    const server = deskServer(order({ lines: [sentLine] }), { WebPosUpdateLines: [serverError('POS_APPROVAL_REQUIRED')] });
    mountDesk(server, { extra: { WebPosStaff: q({ venueStaffMembers: [staff({ role: 'CHEF' })] }) } });
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'Void Cold coffee' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Void Cold coffee' })).getByRole('button', { name: 'Void item' }));
    expect(await screen.findByText('No manager has a PIN yet. Set one in POS settings.')).toBeTruthy();
  });

  it('asks the manager to be chosen when there are several', async () => {
    const server = deskServer(order({ lines: [sentLine] }), { WebPosUpdateLines: [serverError('POS_APPROVAL_REQUIRED')] });
    mountDesk(server, { extra: { WebPosStaff: q({ venueStaffMembers: [staff(), staff({ id: 's-9', name: 'Zara Khan' })] }) } });
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'Void Cold coffee' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Void Cold coffee' })).getByRole('button', { name: 'Void item' }));
    fireEvent.change(await screen.findByTestId('approval-pin'), { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('approval-submit'));
    expect(await screen.findByText('Choose the manager')).toBeTruthy();
    expect(screen.getByText('Use 4 to 6 numbers')).toBeTruthy();
  });

  it('shows a failed staff read inside the step with Try again', async () => {
    let fail = true;
    const server = deskServer(order({ lines: [sentLine] }), { WebPosUpdateLines: [serverError('POS_APPROVAL_REQUIRED')] });
    mountDesk(server, { extra: { WebPosStaff: () => (fail ? serverError('INTERNAL', 'Staff unreadable') : q({ venueStaffMembers: [staff()] })) } });
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'Void Cold coffee' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Void Cold coffee' })).getByRole('button', { name: 'Void item' }));
    const alert = await screen.findByTestId('approval-staff-error');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('approval-form')).toBeTruthy();
  });
});
