import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { chai, line, order, q, serverError, soldOut, table } from './posFixtures';
import { deskServer, inputsOf, mountDesk, openBill, tapDish } from './deskServer';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const sentLine = line({ id: 'l-2', name: 'Cold coffee', dish_id: 'd-coffee', size: 'Large', modifiers: [{ group: 'Milk', name: 'Oat', price_paise: 3000 }], note: 'No ice', qty: 1, line_paise: 18000, kot_id: 'k-1', sent: true });

describe('Starting a dine-in bill', () => {
  const tables = [table({ floor: 'Ground' }), table({ id: 't-2', label: 'T2', seats: 2, status: 'IN_USE' }), table({ id: 't-3', label: 'T3', active: false })];
  const extra = { WebPosTables: q({ venueTables: { tables } }) };

  it('starts with the guests counted and the table picked, then the next bill starts afresh', async () => {
    const server = deskServer(order({ guests: 3, table_id: 't-1', table_label: 'T1' }));
    mountDesk(server, { extra });
    const less = await screen.findByRole('button', { name: 'One less guest' });
    expect((less as HTMLButtonElement).disabled).toBe(true);
    const more = screen.getByRole('button', { name: 'One more guest' });
    for (let i = 0; i < 3; i += 1) fireEvent.click(more);
    fireEvent.click(less);
    expect(screen.getByTestId('pos-new-guests-count').textContent).toBe('3');
    expect(getComputedStyle(screen.getByTestId('pos-new-guests-row')).justifyContent).toBe('space-between');
    fireEvent.mouseDown(await screen.findByLabelText('Table'));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(['No table', 'T1 · Ground · 4 seats · Free', 'T2 · 2 seats · Occupied']);
    fireEvent.click(within(listbox).getByText(/^T1/));
    const bill = await openBill();
    expect(inputsOf(server, 'WebPosCreateOrder')[0]).toMatchObject({ type: 'DINE_IN', guests: 3, table_id: 't-1' });
    expect(within(bill).getByText('3 guests')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pos-new-bill-button'));
    expect((await screen.findByTestId('pos-new-guests-count')).textContent).toBe('1');
    expect((await screen.findByLabelText('Table')).textContent).toBe('No table');
  });

  it('asks for no table while Tables is off, and for neither on a takeaway', async () => {
    const server = deskServer(order({ guests: 1 }));
    mountDesk(server, { flags: [VENUE_SMART_FLAGS.POS] });
    expect(await screen.findByTestId('pos-new-guests')).toBeTruthy();
    expect(screen.queryByLabelText('Table')).toBeNull();
    expect(server.sent.some((op) => op.name === 'WebPosTables')).toBe(false);
    fireEvent.click(screen.getByTestId('pos-type-TAKEAWAY'));
    expect(screen.queryByTestId('pos-new-guests')).toBeNull();
    const bill = await openBill();
    const [create] = inputsOf(server, 'WebPosCreateOrder');
    expect(create).not.toHaveProperty('guests');
    expect(create).not.toHaveProperty('table_id');
    expect(within(bill).queryByText(/guests/)).toBeNull();
  });

  it('starts on no table when none is picked', async () => {
    const server = deskServer();
    mountDesk(server, { extra });
    await openBill();
    expect(inputsOf(server, 'WebPosCreateOrder')[0]).toMatchObject({ guests: 1, table_id: null });
  });
});

describe('The note for the kitchen', () => {
  it('adds a note to the whole bill with the unsent items as they are, then changes it', async () => {
    const server = deskServer(order({ lines: [line(), sentLine] }), { WebPosUpdateLines: [order({ lines: [line(), sentLine], note: 'Serve together', version: 2 })] });
    mountDesk(server);
    const bill = await openBill();
    expect(within(bill).queryByTestId('pos-bill-note')).toBeNull();
    fireEvent.click(within(bill).getByText('Add a note for the kitchen'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Note for the kitchen' }), { target: { value: ' Serve together ' } });
    fireEvent.click(screen.getByTestId('note-submit'));
    expect((await within(bill).findByTestId('pos-bill-note')).textContent).toBe('Note: Serve together');
    await waitFor(() => expect(screen.queryByTestId('note-dialog')).toBeNull());
    const [sent] = inputsOf(server, 'WebPosUpdateLines');
    expect(sent).toMatchObject({ order_id: 'o-1', expected_version: 1, note: 'Serve together' });
    expect(sent.lines).toEqual([expect.objectContaining({ line_id: 'l-1', qty: 2 })]);
    expect(within(bill).getByTestId('pos-bill-note-edit').textContent).toBe('Change the note');
  });

  it('keeps the step open when the note is refused, and Cancel closes it', async () => {
    const server = deskServer(order({ note: 'No onion' }), { WebPosUpdateLines: [serverError('POS_ORDER_CLOSED')] });
    mountDesk(server);
    fireEvent.click(within(await openBill()).getByTestId('pos-bill-note-edit'));
    expect(((await screen.findByRole('textbox', { name: 'Note for the kitchen' })) as HTMLTextAreaElement).value).toBe('No onion');
    fireEvent.click(screen.getByTestId('note-submit'));
    expect(await screen.findByText('This bill is already paid or voided.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('note-cancel'));
    await waitFor(() => expect(screen.queryByTestId('note-dialog')).toBeNull());
  });

  it('only shows the note of a closed bill', async () => {
    mountDesk(deskServer(order({ status: 'VOID', note: 'No onion' })));
    const bill = await openBill();
    expect(within(bill).getByTestId('pos-bill-note').textContent).toBe('Note: No onion');
    expect(within(bill).queryByTestId('pos-bill-note-edit')).toBeNull();
  });
});

describe('Ringing up a bill', () => {
  it('starts a takeaway bill from the first dish, then adds the next dish to the same bill', async () => {
    const server = deskServer(order({ type: 'TAKEAWAY', lines: [line({ qty: 1, line_paise: 2000 })], total_paise: 2000, due_paise: 2000 }));
    mountDesk(server);
    expect(await screen.findByText('Pick a dish from the menu to start a bill.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pos-type-TAKEAWAY'));
    fireEvent.click(screen.getByTestId('pos-type-TAKEAWAY'));
    const bill = await openBill();
    expect(within(bill).getByText('Bill B-101')).toBeTruthy();
    expect(within(bill).getByText('Takeaway')).toBeTruthy();
    expect(within(bill).getByTestId('pos-total').textContent).toContain('20');
    const [create] = inputsOf(server, 'WebPosCreateOrder');
    expect(create).toMatchObject({ venue_id: 'venue-1', register_id: 'reg-1', type: 'TAKEAWAY', lines: [{ dish_id: 'd-chai', qty: 1 }] });
    expect(typeof create.client_op_id).toBe('string');

    await tapDish('d-chai');
    await waitFor(() => expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosUpdateLines')[0]).toMatchObject({
      order_id: 'o-1',
      expected_version: 1,
      lines: [{ line_id: 'l-1', dish_id: 'd-chai', size: null, modifiers: [], note: null, qty: 1 }, { dish_id: 'd-chai', qty: 1 }],
    });
  });

  it('asks for a size and the required choices of a dish that has them, with the price of one', async () => {
    const server = deskServer();
    mountDesk(server);
    await tapDish('d-coffee');
    const dialog = await screen.findByTestId('dish-pick-dialog');
    expect(within(dialog).getByText('Choose for Cold coffee')).toBeTruthy();
    expect(within(dialog).getByTestId('dish-pick-dialog-subtitle').textContent).toBe('₹120');
    expect(within(dialog).getByText('Milk · Required')).toBeTruthy();
    expect(within(dialog).getByText('Extras · Choose any')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('dish-pick-submit'));
    expect(await within(dialog).findByText('Choose Milk')).toBeTruthy();

    fireEvent.click(within(dialog).getByLabelText(/^Large/));
    fireEvent.click(within(dialog).getByLabelText(/^Oat/));
    fireEvent.click(within(dialog).getByLabelText(/^Dairy/));
    fireEvent.click(within(dialog).getByLabelText(/^Oat/));
    fireEvent.click(within(dialog).getByLabelText(/^Ice cream/));
    fireEvent.click(within(dialog).getByLabelText(/^Syrup/));
    fireEvent.click(within(dialog).getByLabelText(/^Syrup/));
    fireEvent.change(within(dialog).getByLabelText('Note for the kitchen (optional)'), { target: { value: '  less ice ' } });
    expect(within(dialog).getByTestId('dish-pick-submit').textContent).toContain('220');
    fireEvent.click(within(dialog).getByTestId('dish-pick-submit'));
    await waitFor(() => expect(inputsOf(server, 'WebPosCreateOrder')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosCreateOrder')[0].lines).toEqual([
      { dish_id: 'd-coffee', size: 'Large', modifiers: [{ group: 'Milk', option: 'Oat' }, { group: 'Extras', option: 'Ice cream' }], note: 'less ice', qty: 1 },
    ]);
  });

  it('closes the picker without adding anything on Cancel', async () => {
    const server = deskServer();
    mountDesk(server);
    await tapDish('d-coffee');
    fireEvent.click(await screen.findByTestId('dish-pick-cancel'));
    await waitFor(() => expect(screen.queryByTestId('dish-pick-dialog')).toBeNull());
    expect(inputsOf(server, 'WebPosCreateOrder')).toHaveLength(0);
  });

  it('keeps sold-out dishes visible but not tappable, and searches by name', async () => {
    mountDesk(deskServer(), { dishes: [chai, soldOut, { ...chai, id: 'd-plain', name: 'Plain water', category: '' }] });
    const samosa = await screen.findByTestId('pos-dish-d-samosa');
    expect(samosa.textContent).toContain('Sold out');
    expect((samosa as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Snacks')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search the menu'), { target: { value: 'WATER' } });
    expect(screen.queryByTestId('pos-dish-d-chai')).toBeNull();
    expect(screen.getByTestId('pos-dish-d-plain')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search the menu'), { target: { value: 'pizza' } });
    expect(screen.getByText('No dish matches “pizza”.')).toBeTruthy();
  });

  it('says so when the menu has no dishes yet', async () => {
    mountDesk(deskServer(), { dishes: [] });
    expect(await screen.findByText('No dishes yet. Add dishes in Food Menu.')).toBeTruthy();
  });

  it('changes the quantity of a line the kitchen has not seen, down to removing it', async () => {
    const server = deskServer(order({ lines: [line({ qty: 1 }), sentLine, line({ id: 'l-3', voided: true, sent: true })] }));
    mountDesk(server);
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'One more Masala chai' }));
    await waitFor(() => expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosUpdateLines')[0].lines).toEqual([{ line_id: 'l-1', dish_id: 'd-chai', size: null, modifiers: [], note: null, qty: 2 }]);
    fireEvent.click(within(bill).getByRole('button', { name: 'Remove Masala chai' }));
    await waitFor(() => expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(2));
    expect(inputsOf(server, 'WebPosUpdateLines')[1].lines).toEqual([]);
    expect(within(bill).getByTestId('pos-line-l-2').textContent).toContain('Large · Oat · No ice · Sent to kitchen');
    expect(within(bill).getByTestId('pos-line-l-3').textContent).toContain('Voided');
  });

  it('lowers a line of two by one', async () => {
    const server = deskServer();
    mountDesk(server);
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'One less Masala chai' }));
    await waitFor(() => expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(1));
    expect((inputsOf(server, 'WebPosUpdateLines')[0].lines as { qty: number }[])[0].qty).toBe(1);
  });

  it('shows an empty bill as having no items yet', async () => {
    mountDesk(deskServer(order({ lines: [] })));
    const bill = await openBill();
    expect(within(bill).getByText('No items yet.')).toBeTruthy();
  });

  it('clears the desk for the next bill', async () => {
    mountDesk(deskServer());
    const bill = await openBill();
    fireEvent.click(within(bill).getByTestId('pos-new-bill-button'));
    expect(await screen.findByTestId('pos-new-bill')).toBeTruthy();
  });

  it('reads the bill again and says so when another screen changed it first', async () => {
    const server = deskServer(order(), { WebPosUpdateLines: [serverError('POS_CONFLICT')] });
    mountDesk(server);
    const bill = await openBill();
    const reads = server.sent.filter((op) => op.name === 'WebPosOrder').length;
    fireEvent.click(within(bill).getByRole('button', { name: 'One more Masala chai' }));
    expect(await screen.findByText(/changed on another screen/)).toBeTruthy();
    await waitFor(() => expect(server.sent.filter((op) => op.name === 'WebPosOrder').length).toBeGreaterThan(reads));
  });
});
