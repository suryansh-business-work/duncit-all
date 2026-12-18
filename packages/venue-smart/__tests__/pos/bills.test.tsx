import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { line, m, order, orderList, payment, q, refund, row, serverError } from './posFixtures';
import { deskServer, inputsOf, mountDesk, openBill } from './deskServer';

afterEach(() => vi.restoreAllMocks());

const atTable = order({ id: 'o-2', order_no: 'B-102', table_id: 't-4', table_label: 'T4' });
const tableRow = row({ id: 'o-2', order_no: 'B-102', table_label: 'T4' });
const plainRow = row({ id: 'o-3', order_no: 'B-103' });

/** The day's bills by tab, and each bill as the server has it. */
const listed = {
  WebPosOrders: (variables: Record<string, unknown>) =>
    q({ venuePosOrders: orderList(variables.status === 'OPEN' ? [tableRow, plainRow] : [], { open: 2, held: 1, paid: 5, void: 0 }) }),
  WebPosOrder: (variables: Record<string, unknown>) => q({ venuePosOrder: variables.id === 'o-2' ? atTable : order({ id: 'o-3', order_no: 'B-103' }) }),
};

/** The grid row a cell sits in. */
const rowOf = (cell: HTMLElement): HTMLElement => {
  const found = cell.closest('[role="row"]');
  if (!found) throw new Error('cell is not inside a grid row');
  return found as HTMLElement;
};

describe('The day of bills', () => {
  it('shows each tab with its count and the open bills with their table, and a row puts that bill on the desk', async () => {
    const server = deskServer();
    mountDesk(server, { extra: listed });
    expect(await screen.findByTestId('pos-bills-tab-OPEN')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('pos-bills-tab-PAID').textContent).toBe('Paid today (5)'));
    expect(screen.getByTestId('pos-bills-tab-HELD').textContent).toBe('Held (1)');
    const open = rowOf(await screen.findByText('B-102'));
    expect(within(open).getByText('T4')).toBeTruthy();
    fireEvent.click(within(open).getByText('B-102'));
    const bill = await screen.findByTestId('pos-bill');
    expect(within(bill).getByText('Bill B-102')).toBeTruthy();
    expect(within(bill).getByText('Table T4')).toBeTruthy();
  });

  it('finds a bill by its number or table', async () => {
    mountDesk(deskServer(), { extra: listed });
    await screen.findByText('B-103');
    fireEvent.change(screen.getByPlaceholderText('Search bills'), { target: { value: 'T4' } });
    await waitFor(() => expect(screen.queryByText('B-103')).toBeNull());
    expect(screen.getByText('B-102')).toBeTruthy();
  });

  it('keeps its own tab when the host does not hold one, and reads that tab', async () => {
    const server = deskServer();
    mountDesk(server, { extra: listed });
    fireEvent.click(await screen.findByTestId('pos-bills-tab-HELD'));
    expect(await screen.findByText('No bills here.')).toBeTruthy();
    expect(screen.getByTestId('pos-bills-tab-HELD').getAttribute('aria-selected')).toBe('true');
    expect(server.sent.filter((op) => op.name === 'WebPosOrders').map((op) => op.variables.status)).toContain('HELD');
  });

  it('opens on the tab the host holds and hands a switch back to the host', async () => {
    const onChange = vi.fn();
    const server = deskServer();
    mountDesk(server, { extra: listed, billsTab: { value: 'PAID', onChange } });
    expect(await screen.findByText('No bills here.')).toBeTruthy();
    expect(screen.getByTestId('pos-bills-tab-PAID').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByTestId('pos-bills-tab-HELD'));
    expect(onChange).toHaveBeenCalledWith('HELD');
    expect(screen.getByTestId('pos-bills-tab-PAID').getAttribute('aria-selected')).toBe('true');
  });

  it('opens on Open when the host holds a tab it does not have', async () => {
    mountDesk(deskServer(), { extra: listed, billsTab: { value: 'LOST', onChange: vi.fn() } });
    expect(await screen.findByText('B-102')).toBeTruthy();
    expect(screen.getByTestId('pos-bills-tab-OPEN').getAttribute('aria-selected')).toBe('true');
  });

  it('shows a failed read of the bills with Try again', async () => {
    let fail = true;
    mountDesk(deskServer(), { extra: { ...listed, WebPosOrders: () => (fail ? serverError('INTERNAL', 'Bills unreadable') : q({ venuePosOrders: orderList([tableRow]) })) } });
    const alert = await screen.findByTestId('pos-bills-error');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('B-102')).toBeTruthy();
  });
});

describe('Older bills', () => {
  const old = row({ id: 'o-9', order_no: 'B-009', status: 'PAID', due_paise: 0 });
  const older = row({ id: 'o-8', order_no: 'B-008', status: 'PAID', due_paise: 0 });
  const counts = { open: 0, held: 0, paid: 240, void: 0 };
  const listReads = (server: ReturnType<typeof deskServer>) => server.sent.filter((op) => op.name === 'WebPosOrders').map((op) => op.variables);

  /** Today has nothing paid; the last days have more bills than one read gives, and a search finds the older one. */
  const paidTab = () => {
    const server = deskServer();
    mountDesk(server, {
      billsTab: { value: 'PAID', onChange: vi.fn() },
      extra: {
        WebPosOrders: (variables: Record<string, unknown>) => {
          if (!variables.since) return q({ venuePosOrders: orderList([], counts) });
          const items = variables.search ? [older] : [old];
          return q({ venuePosOrders: { ...orderList(items, counts), total: variables.search ? 1 : 240 } });
        },
        WebPosOrder: q({ venuePosOrder: order({ id: 'o-8', order_no: 'B-008', status: 'PAID', paid_paise: 4000, due_paise: 0, payments: [payment()] }) }),
      },
    });
    return server;
  };

  it('reaches back 7 or 30 days for paid bills, says how many there are, and opens an older one for its refund', async () => {
    const server = paidTab();
    expect(await screen.findByText('No bills here.')).toBeTruthy();
    expect(screen.queryByTestId('pos-bills-latest')).toBeNull();
    fireEvent.click(screen.getByTestId('pos-bills-period-TODAY'));
    fireEvent.click(screen.getByTestId('pos-bills-period-WEEK'));
    expect(await screen.findByText('B-009')).toBeTruthy();
    expect(screen.getByTestId('pos-bills-tab-PAID').textContent).toBe('Paid (240)');
    expect(screen.getByTestId('pos-bills-tab-OPEN').textContent).toBe('Open (0)');
    expect(screen.getByTestId('pos-bills-latest').textContent).toBe('Showing the latest 1 of 240. Search to find an older one.');
    const since = listReads(server).at(-1)?.since as string;
    expect(Math.round((Date.now() - Date.parse(since)) / 3_600_000)).toBe(7 * 24);

    fireEvent.change(screen.getByPlaceholderText('Search bills'), { target: { value: ' B-008 ' } });
    fireEvent.click(await screen.findByText('B-008'));
    expect(listReads(server).at(-1)).toMatchObject({ status: 'PAID', since, search: 'B-008', page_size: 100 });
    const bill = await screen.findByTestId('pos-bill');
    expect(within(bill).getByText('Bill B-008')).toBeTruthy();
    expect(within(bill).getByTestId('pos-refund-open')).toBeTruthy();
  });

  it('says when the search did not go through, and Try again asks once more', async () => {
    let fail = true;
    const found = (variables: Record<string, unknown>) => (variables.search && fail ? serverError('INTERNAL', 'Search is down') : null);
    mountDesk(deskServer(), {
      billsTab: { value: 'PAID', onChange: vi.fn() },
      extra: {
        WebPosOrders: (variables: Record<string, unknown>) => found(variables) ?? (variables.search ? q({ venuePosOrders: orderList([older], counts) }) : q({ venuePosOrders: { ...orderList([old], counts), total: 240 } })),
      },
    });
    expect(await screen.findByText('B-009')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Search bills'), { target: { value: 'B-777' } });
    const alert = (await screen.findByText(/Search is down/)).closest('[role="alert"]') as HTMLElement;
    fail = false;
    fireEvent.click(within(alert).getByRole('button'));
    expect(await screen.findByText('B-008')).toBeTruthy();
  });

  it('asks for no period while the open bills are shown', async () => {
    mountDesk(deskServer(), { extra: listed });
    expect(await screen.findByText('B-102')).toBeTruthy();
    expect(screen.queryByTestId('pos-bills-period-WEEK')).toBeNull();
  });
});

describe('One write at a time', () => {
  it('sends a double-clicked Hold once', async () => {
    const server = deskServer(order(), { WebPosHold: [order({ status: 'HELD', version: 2 })] });
    mountDesk(server);
    await openBill();
    const hold = screen.getByTestId('pos-hold');
    fireEvent.click(hold);
    fireEvent.click(hold);
    expect(await screen.findByText('Bill held')).toBeTruthy();
    expect(inputsOf(server, 'WebPosHold')).toHaveLength(1);
  });

  it('changes one line and sends the other unsent lines as they are', async () => {
    const server = deskServer(order({ lines: [line(), line({ id: 'l-2', dish_id: 'd-coffee', name: 'Cold coffee', qty: 1, line_paise: 12000 })] }));
    mountDesk(server);
    const bill = await openBill();
    fireEvent.click(within(bill).getByRole('button', { name: 'One more Cold coffee' }));
    await waitFor(() => expect(inputsOf(server, 'WebPosUpdateLines')).toHaveLength(1));
    expect(inputsOf(server, 'WebPosUpdateLines')[0].lines).toEqual([expect.objectContaining({ line_id: 'l-1', qty: 2 }), expect.objectContaining({ line_id: 'l-2', qty: 2 })]);
  });

  it('says the bill changed elsewhere when a payment meets a newer bill', async () => {
    mountDesk(deskServer(), { extra: { WebPosCash: serverError('POS_CONFLICT') } });
    await openBill();
    fireEvent.click(screen.getByTestId('pos-pay'));
    const dialog = await screen.findByTestId('pay-dialog');
    fireEvent.change(within(dialog).getByLabelText('Cash received (₹)'), { target: { value: '40' } });
    fireEvent.click(within(dialog).getByTestId('pay-submit'));
    expect(await screen.findByText(/changed/i)).toBeTruthy();
    expect(within(dialog).getByTestId('pay-submit')).toBeTruthy();
  });
});

describe('Closing the refund steps with Escape', () => {
  const paid = order({ status: 'PAID', paid_paise: 4000, due_paise: 0, payments: [payment()], refunds: [refund()], refund_requested_paise: 1000 });

  it('closes the refund request and the turn-down step without sending anything', async () => {
    const server = deskServer(paid);
    mountDesk(server, { extra: { WebPosRequestRefund: m({ requestVenuePosRefund: paid }) } });
    await openBill();
    fireEvent.click(await screen.findByTestId('pos-refund-open'));
    fireEvent.keyDown(await screen.findByTestId('refund-form'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('refund-dialog')).toBeNull());
    fireEvent.click(screen.getByTestId('pos-refund-reject-r-1'));
    fireEvent.keyDown(await screen.findByTestId('refund-reject-form'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('refund-reject-dialog')).toBeNull());
    expect(server.sent.filter((op) => op.name.includes('Refund'))).toHaveLength(0);
  });
});
