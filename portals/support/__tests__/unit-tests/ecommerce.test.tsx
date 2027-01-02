import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'react-router';
import { type MockedResponse } from '@apollo/client/testing';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ITEM_TICKETS, ITEM_TICKET_COUNTS, type ItemTicketRow, type TicketOrderItem } from '../../src/graphql/ecommerce';
import EcommerceOverviewPage from '../../src/pages/ecommerce/EcommerceOverviewPage';
import ItemIssuesPage from '../../src/pages/ecommerce/ItemIssuesPage';
import { buildColumns, getItemTicketRowId } from '../../src/pages/ecommerce/ItemIssuesPage/columns';
import TicketDetailPage from '../../src/pages/tickets/TicketDetailPage';
import TicketInfoPanel from '../../src/pages/tickets/TicketDetailPage/TicketInfoPanel';
import TicketOrderItemCard from '../../src/pages/tickets/TicketDetailPage/TicketOrderItemCard';
import { makeTicket, markTicketReadMock, ticketMock } from '../mocks/ticket.mock';
import { renderWithProviders } from '../testkit';

const sockMock = vi.hoisted(() => ({ events: {} as Record<string, () => void> }));
vi.mock('../../src/lib/useSupportSocket', () => ({
  useSupportSocket: (events: Record<string, () => void>) => {
    sockMock.events = events;
    return { current: null };
  },
}));

/** Only the "no data came back" case swaps the client; every other test keeps the real one. */
const apollo = vi.hoisted(() => ({ client: null as null | { query: () => Promise<object> } }));
vi.mock('@apollo/client/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@apollo/client/react')>();
  return { ...actual, useApolloClient: () => apollo.client ?? actual.useApolloClient() };
});

afterEach(() => {
  apollo.client = null;
  vi.unstubAllGlobals();
});

const countsMock = (open: number): MockedResponse => {
  const page = (total: number) => ({ __typename: 'TicketPage', total });
  return {
    request: { query: ITEM_TICKET_COUNTS },
    result: { data: { open: page(open), pending: page(2), resolved: page(3), closed: page(4) } },
  };
};

const row = (over: Partial<ItemTicketRow['order_item']> = {}): ItemTicketRow => ({
  id: 't1',
  ticket_no: 'ST-1',
  status: 'OPEN',
  last_message_at: new Date().toISOString(),
  created_at: new Date().toISOString(),
  user: { id: 'u1', name: 'Riya' },
  order_item: {
    order_no: 'PO-77',
    name: 'Bowl',
    variant_label: 'Large',
    brand_name: 'Acme',
    issue_type: 'DAMAGED',
    ...over,
  },
});

const rowsMock = (rows: ItemTicketRow[]): MockedResponse => ({
  request: { query: ITEM_TICKETS, variables: () => true },
  result: {
    data: {
      tickets: {
        __typename: 'TicketPage',
        total: rows.length,
        items: rows.map((r) => ({
          ...r,
          __typename: 'Ticket',
          user: { ...r.user, __typename: 'TicketActor' },
          order_item: { ...r.order_item, __typename: 'TicketOrderItem' },
        })),
      },
    },
  },
  maxUsageCount: 5,
});

const item = (over: Partial<TicketOrderItem> = {}): TicketOrderItem => ({
  order_id: 'o1',
  order_no: 'PO-77',
  product_id: 'p1',
  variant_id: 'v1',
  name: 'Bowl',
  variant_label: 'Large',
  image_url: 'https://img/bowl.jpg',
  qty: 2,
  unit_cost: 300,
  currency_symbol: '₹',
  brand_name: 'Acme',
  issue_type: 'DEFECTIVE',
  order: {
    fulfilment_status: 'OUT_FOR_DELIVERY',
    fulfilment_method: 'SHIP',
    currency_symbol: '₹',
    total: 700,
    payment_ref: 'pay_123',
    courier_name: 'BlueDart',
    awb: 'AWB9',
    placed_at: '2026-12-18T10:00:00.000Z',
    delivered_at: '2026-12-20T10:00:00.000Z',
  },
  ...over,
});

describe('EcommerceOverviewPage', () => {
  const renderOverview = (mocks: MockedResponse[]) =>
    renderWithProviders(<></>, {
      mocks,
      initialEntries: ['/ecommerce'],
      routes: (
        <>
          <Route path="/ecommerce" element={<EcommerceOverviewPage />} />
          <Route path="/ecommerce/issues" element={<div>ITEM QUEUE</div>} />
        </>
      ),
    });
  const count = (id: string) => screen.getByTestId(`ecommerce-count-${id}`);

  it('warns about the store and refunds, counts each status and reloads on live events', async () => {
    renderOverview([countsMock(1), countsMock(9)]);
    expect(count('open')).toHaveTextContent('0');
    expect(screen.getByText(/refund/i)).toBeInTheDocument();
    await waitFor(() => expect(count('open')).toHaveTextContent('1'));
    expect(count('pending')).toHaveTextContent('2');
    expect(count('resolved')).toHaveTextContent('3');
    expect(count('closed')).toHaveTextContent('4');

    act(() => sockMock.events.onTicketNew());
    await waitFor(() => expect(count('open')).toHaveTextContent('9'));

    // Nothing left to answer: the failed reload is caught and said on screen.
    act(() => sockMock.events.onTicketUpdate());
    await waitFor(() => expect(screen.getByText(/could not/i)).toBeInTheDocument());
  });

  it('opens the queue from a count', async () => {
    renderOverview([countsMock(1)]);
    fireEvent.click(within(count('open')).getByRole('button'));
    expect(screen.getByText('ITEM QUEUE')).toBeInTheDocument();
  });

  it('opens the queue from the button', () => {
    renderOverview([countsMock(1)]);
    fireEvent.click(screen.getByRole('button', { name: /see item issues/i }));
    expect(screen.getByText('ITEM QUEUE')).toBeInTheDocument();
  });
});

describe('ItemIssuesPage', () => {
  it('lists the reports, reloads on live events and opens one', async () => {
    renderWithProviders(<></>, {
      mocks: [rowsMock([row()])],
      initialEntries: ['/ecommerce/issues'],
      routes: (
        <>
          <Route path="/ecommerce/issues" element={<ItemIssuesPage />} />
          <Route path="/ecommerce/issues/:id" element={<div>ITEM TICKET</div>} />
        </>
      ),
    });
    await waitFor(() => expect(screen.getByText('PO-77')).toBeInTheDocument());
    expect(screen.getByText('Bowl (Large)')).toBeInTheDocument();
    act(() => {
      sockMock.events.onTicketNew();
      sockMock.events.onTicketUpdate();
    });
    await waitFor(() => expect(screen.getByText('PO-77')).toBeInTheDocument());
    fireEvent.click(screen.getByText('PO-77'));
    await waitFor(() => expect(screen.getByText('ITEM TICKET')).toBeInTheDocument());
  });

  it('shows an empty queue when the answer carries no data', async () => {
    const query = vi.fn().mockResolvedValue({});
    apollo.client = { query };
    renderWithProviders(<ItemIssuesPage />);
    await waitFor(() => expect(query).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('PO-77')).not.toBeInTheDocument());
  });

  it('reads every column off the ticket', () => {
    const columns = buildColumns((key: string) => key);
    const values = (r: ItemTicketRow) =>
      Object.fromEntries(columns.map((c) => [c.field, c.valueGetter?.(r)]));

    expect(getItemTicketRowId(row())).toBe('t1');
    expect(values(row())).toMatchObject({
      ticket_no: 'ST-1',
      order_no: 'PO-77',
      item_name: 'Bowl (Large)',
      brand_name: 'Acme',
      issue_type: 'support.ecommerce.typeDamaged',
      user: 'Riya',
      status: 'OPEN',
    });
    expect(values(row()).last_message_at).toMatch(/ago/);
    expect(values(row()).created_at).toMatch(/ago/);
    expect(values(row({ variant_label: '', brand_name: '' }))).toMatchObject({
      item_name: 'Bowl',
      brand_name: 'support.ecommerce.duncitBrand',
    });

    const status = columns.find((c) => c.field === 'status');
    render(<>{status?.cellRenderer?.(row())}</>);
    expect(screen.getByText('OPEN')).toBeInTheDocument();
  });
});

describe('TicketOrderItemCard', () => {
  it('shows the item, the brand and where the order stands', () => {
    renderWithProviders(<TicketOrderItemCard item={item()} />);
    const card = screen.getByTestId('ticket-order-item');
    for (const text of ['Bowl (Large)', 'Acme', 'PO-77', 'OUT FOR DELIVERY', 'pay_123', 'BlueDart', 'AWB9']) {
      expect(card).toHaveTextContent(text);
    }
    expect(card.querySelector('img')).toHaveAttribute('src', 'https://img/bowl.jpg');
  });

  it('leaves out what the order does not have yet', () => {
    const order = { ...item().order!, payment_ref: '', courier_name: '', awb: '', delivered_at: null };
    renderWithProviders(<TicketOrderItemCard item={item({ order, variant_label: '', brand_name: '', image_url: '' })} />);
    const card = screen.getByTestId('ticket-order-item');
    expect(card).toHaveTextContent(/not marked delivered/i);
    expect(card).toHaveTextContent('Duncit');
    expect(card).not.toHaveTextContent('BlueDart');
    expect(card).not.toHaveTextContent('pay_123');
    expect(card).not.toHaveTextContent('(Large)');
    expect(card.querySelector('img')).toBeNull();
  });

  it('says so when the order record is gone', () => {
    renderWithProviders(<TicketOrderItemCard item={item({ order: null })} />);
    const card = screen.getByTestId('ticket-order-item');
    expect(card).toHaveTextContent('PO-77');
    expect(card).not.toHaveTextContent('OUT FOR DELIVERY');
    expect(card).toHaveTextContent(/no longer/i);
  });

  it('sits in the ticket’s side panel for an item report only', () => {
    // A wide screen, where the panel shows its details without being asked.
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));
    const ticket = makeTicket({ order_item: item() }) as Parameters<typeof TicketInfoPanel>[0]['ticket'];
    renderWithProviders(<TicketInfoPanel ticket={ticket} />);
    expect(screen.getByTestId('ticket-order-item')).toBeInTheDocument();
  });

  it('goes back to the item queue from an item ticket', async () => {
    renderWithProviders(<></>, {
      mocks: [ticketMock(null), markTicketReadMock()],
      initialEntries: ['/ecommerce/issues/t1'],
      routes: (
        <>
          <Route path="/ecommerce/issues/:id" element={<TicketDetailPage backTo="/ecommerce/issues" />} />
          <Route path="/ecommerce/issues" element={<div>ITEM QUEUE</div>} />
        </>
      ),
    });
    await waitFor(() => expect(screen.getByText(/could not be found/i)).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Back'));
    expect(screen.getByText('ITEM QUEUE')).toBeInTheDocument();
  });
});
