import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { kot, line, m, order, orderList, q, row, serverError, table } from './posFixtures';
import { choose, deskServer, inputsOf, more, mountDesk, openBill, type DeskServer } from './deskServer';

afterEach(() => vi.restoreAllMocks());

const tables = [
  table({ floor: 'Ground' }),
  table({ id: 't-4', label: 'T4', seats: 2, status: 'IN_USE' }),
  table({ id: 't-9', label: 'T9', active: false }),
];

/** The open bills: the one on the desk as the server has it now, and the others. */
const openBills = (server: DeskServer, others: Record<string, unknown>[]) => () => {
  const { id, order_no, type, table_label, status, total_paise, due_paise, created_at } = server.bill;
  return q({ venuePosOrders: orderList([row({ id, order_no, type, table_label, status, total_paise, due_paise, created_at }), ...others]) });
};

describe('Moving a bill to another table', () => {
  it('offers the tables in use with the current one picked, and moves the bill with one operation id', async () => {
    const server = deskServer(order({ table_id: 't-4', table_label: 'T4' }), { WebPosMoveTable: [order({ table_id: 't-1', table_label: 'T1', version: 2 })] });
    mountDesk(server, { extra: { WebPosTables: q({ venueTables: { tables } }) } });
    await openBill();
    await more('Move table');
    const dialog = await screen.findByTestId('move-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Move bill B-101' })).toBeTruthy();
    fireEvent.mouseDown(within(dialog).getByLabelText('Table'));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(['No table', 'T1 · Ground · 4 seats · Free', 'T4 · 2 seats · Occupied']);
    fireEvent.click(within(listbox).getByText(/^T1/));
    fireEvent.click(within(dialog).getByTestId('move-submit'));
    expect(await screen.findByText('Bill moved')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('move-dialog')).toBeNull());
    const [input] = inputsOf(server, 'WebPosMoveTable');
    expect(input).toMatchObject({ order_id: 'o-1', table_id: 't-1' });
    expect(typeof input.client_op_id).toBe('string');
    expect(screen.getByText('Table T1')).toBeTruthy();
  });

  it('takes the bill off any table, and says when the venue has no tables yet', async () => {
    const server = deskServer(order({ table_id: 't-4', table_label: 'T4' }), { WebPosMoveTable: [order({ version: 2 })] });
    mountDesk(server, { extra: { WebPosTables: q({ venueTables: { tables: [] } }) } });
    await openBill();
    await more('Move table');
    const dialog = await screen.findByTestId('move-dialog');
    expect(await within(dialog).findByText('No tables yet. Add them on the Tables page.')).toBeTruthy();
    await choose('Table', 'No table');
    fireEvent.click(within(dialog).getByTestId('move-submit'));
    await waitFor(() => expect(inputsOf(server, 'WebPosMoveTable')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosMoveTable')[0].table_id).toBeNull();
  });

  it('keeps the step open when the move is refused, and Cancel closes it', async () => {
    const server = deskServer(order(), { WebPosMoveTable: [serverError('POS_ORDER_CLOSED')] });
    mountDesk(server, { extra: { WebPosTables: q({ venueTables: { tables } }) } });
    await openBill();
    await more('Move table');
    const dialog = await screen.findByTestId('move-dialog');
    await choose('Table', 'T4 · 2 seats · Occupied');
    fireEvent.click(within(dialog).getByTestId('move-submit'));
    expect(await screen.findByText('This bill is already paid or voided.')).toBeTruthy();
    expect(screen.getByTestId('move-form')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('move-cancel'));
    await waitFor(() => expect(screen.queryByTestId('move-dialog')).toBeNull());
  });

  it('shows a failed table read with Try again', async () => {
    let fail = true;
    mountDesk(deskServer(), { extra: { WebPosTables: () => (fail ? serverError('INTERNAL', 'Tables unreadable') : q({ venueTables: { tables } })) } });
    await openBill();
    await more('Move table');
    const alert = await screen.findByTestId('move-tables-error');
    expect(alert.textContent).toContain('Tables unreadable');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('move-form')).toBeTruthy();
  });
});

describe('Merging another bill in', () => {
  const other = row({ id: 'o-2', order_no: 'B-102', total_paise: 15000, due_paise: 15000 });

  it('offers every other open bill, needs one picked, and merges it in with one operation id', async () => {
    const server = deskServer(order(), { WebPosMerge: [order({ total_paise: 19000, version: 2 })] });
    mountDesk(server, { extra: { WebPosOrders: openBills(server, [other]) } });
    await openBill();
    await more('Merge another bill in');
    const dialog = await screen.findByTestId('merge-dialog');
    expect(await within(dialog).findByText('Every item of the bill you pick moves onto this one, and that bill closes.')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('merge-submit'));
    expect((await within(dialog).findAllByText('Bill to merge in')).length).toBeGreaterThan(1);
    fireEvent.mouseDown(within(dialog).getByLabelText('Bill to merge in'));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual(['Bill B-102 · ₹150']);
    fireEvent.click(within(listbox).getByText('Bill B-102 · ₹150'));
    fireEvent.click(within(dialog).getByTestId('merge-submit'));
    expect(await screen.findByText('Bills merged')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('merge-dialog')).toBeNull());
    const [input] = inputsOf(server, 'WebPosMerge');
    expect(input).toMatchObject({ target_order_id: 'o-1', source_order_id: 'o-2' });
    expect(typeof input.client_op_id).toBe('string');
  });

  it('says when there is no other open bill', async () => {
    const server = deskServer();
    mountDesk(server, { extra: { WebPosOrders: openBills(server, []) } });
    await openBill();
    await more('Merge another bill in');
    expect(await within(await screen.findByTestId('merge-dialog')).findByText('There is no other open bill.')).toBeTruthy();
  });

  it('keeps the step open when the merge is refused', async () => {
    const server = deskServer(order(), { WebPosMerge: [serverError('POS_CONFLICT', 'Changed')] });
    mountDesk(server, { extra: { WebPosOrders: openBills(server, [other]) } });
    await openBill();
    await more('Merge another bill in');
    await screen.findByTestId('merge-form');
    await choose('Bill to merge in', 'Bill B-102 · ₹150');
    fireEvent.click(screen.getByTestId('merge-submit'));
    await waitFor(() => expect(inputsOf(server, 'WebPosMerge')).toHaveLength(1));
    expect(await screen.findByTestId('merge-form')).toBeTruthy();
  });

  it('shows a failed read of the open bills with Try again', async () => {
    const server = deskServer();
    let fail = false;
    const bills = openBills(server, [other]);
    mountDesk(server, { extra: { WebPosOrders: (variables) => (fail && variables.page_size === 100 && variables.status === 'OPEN' ? serverError('INTERNAL', 'Bills unreadable') : bills()) } });
    await openBill();
    fail = true;
    await more('Merge another bill in');
    const alert = await screen.findByTestId('merge-bills-error');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('merge-form')).toBeTruthy();
  });
});

describe('Reprinting a kitchen ticket', () => {
  const sent = (over: Record<string, unknown>) => line({ sent: true, kot_id: 'k-1', ...over });

  it('lists each ticket once, shows what the server hands back, and prints it', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const server = deskServer(order({ lines: [sent({}), sent({ id: 'l-2' }), sent({ id: 'l-3', kot_id: 'k-2' })] }));
    mountDesk(server, { extra: { WebPosReprintKot: m({ reprintVenuePosKot: kot() }) } });
    await openBill();
    fireEvent.click(screen.getByRole('button', { name: 'More for this bill' }));
    expect(await screen.findByRole('menuitem', { name: 'Reprint ticket 2' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reprint ticket 1' }));
    const dialog = await screen.findByTestId('kot-dialog');
    expect(await within(dialog).findByRole('heading', { name: 'Ticket K-7' })).toBeTruthy();
    expect(within(dialog).getByText('Station: Kitchen · B-101 · T4')).toBeTruthy();
    expect(within(dialog).getByText('2 × Masala chai')).toBeTruthy();
    expect(within(dialog).getByText('Less sugar · Hot')).toBeTruthy();
    expect(server.sent.filter((op) => op.name === 'WebPosReprintKot').map((op) => op.variables)).toEqual([{ kot_id: 'k-1' }]);
    fireEvent.click(within(dialog).getByTestId('kot-print'));
    expect(print).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('shows a bar ticket without a table and a line without extras plainly', async () => {
    const server = deskServer(order({ lines: [sent({})] }));
    const bare = kot({ station: 'BAR', table_label: null, lines: [{ line_id: 'l-1', name: 'Cold coffee', size: null, modifiers: [], note: null, qty: 1 }] });
    mountDesk(server, { extra: { WebPosReprintKot: m({ reprintVenuePosKot: bare }) } });
    await openBill();
    await more('Reprint ticket 1');
    const dialog = await screen.findByTestId('kot-dialog');
    expect(await within(dialog).findByText('Station: Bar · B-101')).toBeTruthy();
    const item = within(dialog).getByText('1 × Cold coffee').closest('li');
    expect(item?.textContent).toBe('1 × Cold coffee');
    expect(within(dialog).queryByTestId('kot-note')).toBeNull();
  });

  it('prints the order note for the kitchen on the ticket', async () => {
    mountDesk(deskServer(order({ lines: [sent({})] })), { extra: { WebPosReprintKot: m({ reprintVenuePosKot: kot({ note: 'Serve together' }) }) } });
    await openBill();
    await more('Reprint ticket 1');
    expect((await screen.findByTestId('kot-note')).textContent).toBe('Note: Serve together');
  });

  it('shows a failed reprint with Try again, which asks once more', async () => {
    let fail = true;
    const server = deskServer(order({ lines: [sent({})] }));
    mountDesk(server, { extra: { WebPosReprintKot: () => (fail ? serverError('INTERNAL', 'Printer gone') : m({ reprintVenuePosKot: kot() })) } });
    await openBill();
    await more('Reprint ticket 1');
    const alert = await screen.findByTestId('kot-error');
    expect(alert.textContent).toContain('Printer gone');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('kot-print')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('kot-dialog')).toBeNull());
  });
});
