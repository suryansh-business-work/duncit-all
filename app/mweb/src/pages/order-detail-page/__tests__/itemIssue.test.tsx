import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import OrderItemsSection from '../OrderItemsSection';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ tickets: vi.fn(), flag: vi.fn(), create: vi.fn(), loading: false, notify: vi.fn() }));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => h.tickets(),
  useMutation: () => [h.create, { loading: h.loading }],
}));
vi.mock('../../../hooks/useFeatureFlag', () => ({ useFeatureFlag: () => h.flag() }));
vi.mock('../../../components/notify', () => ({ notify: h.notify }));
vi.mock('../../../forms/order-item-issue', () => ({
  default: (p: { itemLine: string; errorMessage: string | null; onCancel: () => void; onSubmit: (v: object) => void }) => (
    <div data-testid="form">
      <span>{p.itemLine}</span>
      {p.errorMessage && <span data-testid="form-error">{p.errorMessage}</span>}
      <button data-testid="send" onClick={() => p.onSubmit({ issue_type: 'DAMAGED', description: 'Cracked on arrival', photos: ['https://img/1.jpg'] })} />
      <button data-testid="dismiss" onClick={p.onCancel} />
    </div>
  ),
}));

const order = (over: object = {}) => ({
  id: 'o1',
  order_no: 'PO-77',
  fulfilment_method: 'SHIP',
  fulfilment_status: 'DELIVERED',
  cancelled_at: null,
  currency_symbol: '₹',
  payment_method: 'PREPAID',
  payment_ref: '',
  items_total: 900,
  shipping_charge: 0,
  discount_total: 0,
  coins_share: 0,
  total: 900,
  line_items: [{ product_id: 'p1', variant_id: 'v1', name: 'Bowl', variant_label: 'L', qty: 2, unit_cost: 450, gross: 900, image_url: '' }],
  ...over,
});

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
const renderSection = (over: object = {}) =>
  render(
    <MemoryRouter initialEntries={['/orders/o1']}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderItemsSection order={order(over) as never} />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.loading = false;
  h.flag.mockReturnValue(true);
  h.tickets.mockReturnValue({ data: { myOrderItemTickets: [] }, error: undefined });
  h.create.mockResolvedValue({ data: { createOrderItemTicket: { id: 't9' } } });
});

describe('OrderItemsSection', () => {
  it('reports a line and opens the new ticket', async () => {
    renderSection();
    fireEvent.click(screen.getByTestId('item-report-p1'));
    expect(screen.getByTestId('form')).toHaveTextContent(
      fallbackT('mweb.itemIssue.itemLine', { vars: { name: 'Bowl — L', orderNo: 'PO-77' } })
    );
    fireEvent.click(screen.getByTestId('send'));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/tickets/t9'));
    expect(h.create).toHaveBeenCalledWith({
      variables: {
        input: { order_id: 'o1', product_id: 'p1', variant_id: 'v1', issue_type: 'DAMAGED', description: 'Cracked on arrival', photos: ['https://img/1.jpg'] },
      },
    });
    expect(h.notify).toHaveBeenCalledWith(fallbackT('mweb.itemIssue.sent'), 'success');
  });

  it('keeps the dialog open with the server’s words, or a fallback when nothing came back', async () => {
    h.create.mockRejectedValueOnce(new Error('You already have an open ticket'));
    renderSection({ line_items: [{ product_id: 'p1', variant_id: '', name: 'Bowl', variant_label: '', qty: 1, unit_cost: 1, gross: 1, image_url: '' }] });
    fireEvent.click(screen.getByTestId('item-report-p1'));
    fireEvent.click(screen.getByTestId('send'));
    expect(await screen.findByTestId('form-error')).toHaveTextContent('You already have an open ticket');
    h.create.mockResolvedValueOnce({ data: undefined });
    fireEvent.click(screen.getByTestId('send'));
    await waitFor(() => expect(screen.getByTestId('form-error')).toHaveTextContent(fallbackT('mweb.itemIssue.submitFailed')));
    expect(h.notify).not.toHaveBeenCalled();
  });

  it('closes the dialog on cancel, but not while sending', async () => {
    const { unmount } = renderSection();
    fireEvent.click(screen.getByTestId('item-report-p1'));
    fireEvent.click(screen.getByTestId('dismiss'));
    await waitFor(() => expect(screen.queryByTestId('form')).not.toBeInTheDocument());
    unmount();
    h.loading = true;
    renderSection();
    fireEvent.click(screen.getByTestId('item-report-p1'));
    fireEvent.click(screen.getByTestId('dismiss'));
    expect(screen.getByTestId('form')).toBeInTheDocument();
  });

  it('offers the open ticket instead of a second report', () => {
    h.tickets.mockReturnValue({
      data: { myOrderItemTickets: [{ id: 't1', ticket_no: 'ST-1', status: 'PENDING', order_item: { product_id: 'p1', variant_id: 'v1' } }] },
    });
    renderSection();
    expect(screen.queryByTestId('item-report-p1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('item-ticket-p1'));
    expect(screen.getByTestId('where')).toHaveTextContent('/tickets/t1');
  });

  it.each([
    ['the order was cancelled', { fulfilment_status: 'CANCELLED' }, true],
    ['new tickets are switched off', {}, false],
  ])('offers no report when %s', (_why, over, flag) => {
    h.flag.mockReturnValue(flag);
    renderSection(over);
    expect(screen.queryByTestId('item-report-p1')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-items')).toHaveTextContent('Bowl');
  });

  it('says when earlier reports could not be read, and still lists the items', () => {
    h.tickets.mockReturnValue({ data: undefined, error: new Error('down') });
    renderSection();
    expect(screen.getByRole('alert')).toHaveTextContent(fallbackT('mweb.itemIssue.loadFailed'));
    expect(screen.getByTestId('item-report-p1')).toBeInTheDocument();
  });
});
