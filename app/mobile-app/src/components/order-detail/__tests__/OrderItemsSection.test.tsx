import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { AppImage } from '@/components/AppImage';
import { OrderItemsCard } from '@/components/order-detail/OrderItemsCard';
import { OrderItemsSection } from '@/components/order-detail/OrderItemsSection';
import { CreateOrderItemTicketDocument, MyOrderItemTicketsDocument } from '@/graphql/item-issue';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useSupportUpload, type SupportUploadFilter } from '@/hooks/useSupportUpload';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useFeatureFlag', () => ({ useFeatureFlag: jest.fn() }));
jest.mock('@/hooks/useSupportUpload', () => ({ useSupportUpload: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const mockRequest = graphqlRequest as jest.Mock;
const mockFlag = useFeatureFlag as jest.Mock;
const mockUpload = useSupportUpload as jest.Mock;
const pickAndUpload = jest.fn();

const line = (over: Record<string, unknown> = {}) => ({
  product_id: 'p1',
  variant_id: 'v1',
  name: 'Bowl',
  variant_label: 'L',
  qty: 2,
  unit_cost: 450,
  gross: 900,
  image_url: '',
  ...over,
});

const order = (over: Record<string, unknown> = {}) =>
  ({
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
    line_items: [line()],
    ...over,
  }) as never;

/** What the server answers, by operation. */
const answer = (tickets: unknown[] = [], create: () => Promise<unknown> = async () => ({})) =>
  mockRequest.mockImplementation(async (document: unknown) => {
    if (document === MyOrderItemTicketsDocument) return { myOrderItemTickets: tickets };
    // Anything else the sheet's controls ask for (the AI notice's copy) answers empty.
    return document === CreateOrderItemTicketDocument ? create() : {};
  });

const created = async () => ({ createOrderItemTicket: { id: 't9' } });

const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

const fillForm = async () => {
  await press('item-issue-type-DAMAGED');
  fireEvent.changeText(screen.getByTestId('field-description'), 'Cracked when it arrived');
  await press('ticket-attach-add');
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFlag.mockReturnValue(true);
  pickAndUpload.mockResolvedValue('https://img/1.jpg');
  mockUpload.mockReturnValue({ uploading: false, error: '', pickAndUpload });
  answer();
});

describe('OrderItemsSection', () => {
  it('reports a line, reloads and opens the new ticket', async () => {
    answer([], created);
    renderWithProviders(<OrderItemsSection order={order()} />);
    await press('item-report-p1');
    expect(screen.getByText('Bowl — L · Order #PO-77')).toBeOnTheScreen();
    expect(screen.getByTestId('item-issue-warning')).toBeOnTheScreen();

    await fillForm();
    expect(screen.getByText('Photos (1/5)')).toBeOnTheScreen();
    await press('item-issue-submit');

    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('TicketDetails', { ticketId: 't9' }),
    );
    expect(mockRequest).toHaveBeenCalledWith(
      CreateOrderItemTicketDocument,
      {
        input: {
          order_id: 'o1',
          product_id: 'p1',
          variant_id: 'v1',
          issue_type: 'DAMAGED',
          description: 'Cracked when it arrived',
          photos: ['https://img/1.jpg'],
        },
      },
      { auth: true },
    );
    const reads = mockRequest.mock.calls.filter(([doc]) => doc === MyOrderItemTicketsDocument);
    expect(reads).toHaveLength(2);
  });

  it('takes images only', async () => {
    renderWithProviders(<OrderItemsSection order={order()} />);
    await press('item-report-p1');
    const [folder, filter] = mockUpload.mock.calls.at(-1) as [string, SupportUploadFilter];
    expect(folder).toBe('/support/tickets');
    expect(filter.types).toEqual(['image/*']);
    expect(filter.accepts('image/png')).toBe(true);
    expect(filter.accepts('application/pdf')).toBe(false);
    expect(filter.refusal).toBe('Choose an image file.');
  });

  it('says what is missing instead of sending an empty report', async () => {
    renderWithProviders(<OrderItemsSection order={order()} />);
    await press('item-report-p1');
    await press('item-issue-submit');
    expect(await screen.findByTestId('item-issue-photos-error')).toHaveTextContent(
      'Add at least one photo',
    );
    expect(screen.getByText('Pick what is wrong')).toBeOnTheScreen();
    expect(mockRequest.mock.calls.some(([doc]) => doc === CreateOrderItemTicketDocument)).toBe(
      false,
    );
  });

  it('keeps the sheet open with the server’s words, and holds it while sending', async () => {
    let refuse: (error: Error) => void = () => undefined;
    answer(
      [],
      () =>
        new Promise((_resolve, reject) => {
          refuse = reject;
        }),
    );
    renderWithProviders(
      <OrderItemsSection order={order({ line_items: [line({ variant_label: '' })] })} />,
    );
    await press('item-report-p1');
    expect(screen.getByText('Bowl · Order #PO-77')).toBeOnTheScreen();
    await fillForm();
    await press('item-issue-submit');

    expect(screen.getByText('Sending…')).toBeOnTheScreen();
    await press('item-issue-dialog-close');
    expect(screen.getByTestId('item-issue-form')).toBeOnTheScreen();

    await act(async () => refuse(new Error('You already have an open ticket')));
    expect(screen.getByTestId('item-issue-error')).toHaveTextContent(
      'You already have an open ticket',
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('frees the sheet again even when the failure itself cannot be read', async () => {
    const unreadable = Object.defineProperty(new Error('refused'), 'networkError', {
      get() {
        throw new Error('unreadable');
      },
    });
    answer([], () => Promise.reject(unreadable));
    renderWithProviders(<OrderItemsSection order={order()} />);
    await press('item-report-p1');
    await fillForm();
    await press('item-issue-submit');

    expect(screen.queryByText('Sending…')).toBeNull();
    expect(screen.getByTestId('item-issue-form')).toBeOnTheScreen();
    expect(mockNavigate).not.toHaveBeenCalled();
    await press('item-issue-cancel');
    expect(screen.queryByTestId('item-issue-form')).toBeNull();
  });

  it.each(['item-issue-cancel', 'item-issue-dialog-close'])('closes from %s', async (testID) => {
    renderWithProviders(<OrderItemsSection order={order()} />);
    await press('item-report-p1');
    await press(testID);
    expect(screen.queryByTestId('item-issue-form')).toBeNull();
  });

  it('offers the open ticket instead of a second report', async () => {
    answer([
      {
        id: 't1',
        ticket_no: 'ST-1',
        status: 'PENDING',
        order_item: { product_id: 'p1', variant_id: 'v1' },
      },
    ]);
    renderWithProviders(<OrderItemsSection order={order()} />);
    await screen.findByTestId('item-ticket-p1');
    expect(screen.queryByTestId('item-report-p1')).toBeNull();
    await press('item-ticket-p1');
    expect(mockNavigate).toHaveBeenCalledWith('TicketDetails', { ticketId: 't1' });
  });

  it.each([
    ['the order was cancelled', { fulfilment_status: 'CANCELLED' }, true],
    ['new tickets are switched off', {}, false],
  ])('offers no report when %s', async (_why, over, flag) => {
    mockFlag.mockReturnValue(flag);
    renderWithProviders(<OrderItemsSection order={order(over)} />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalled());
    expect(screen.queryByTestId('item-report-p1')).toBeNull();
    expect(screen.getByText('Bowl — L')).toBeOnTheScreen();
  });

  it('says when earlier reports could not be read, and logs why', async () => {
    const log = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    mockRequest.mockRejectedValue(new Error('down'));
    renderWithProviders(<OrderItemsSection order={order()} />);
    expect(await screen.findByTestId('item-tickets-error')).toBeOnTheScreen();
    expect(screen.getByTestId('item-report-p1')).toBeOnTheScreen();
    expect(log).toHaveBeenCalledWith('order-item-tickets', 'load', expect.anything());
    log.mockRestore();
  });
});

describe('OrderItemsCard', () => {
  it('lists the lines without an action when none is given', () => {
    renderWithProviders(<OrderItemsCard order={order()} />);
    expect(screen.getByText('Bowl — L')).toBeOnTheScreen();
    expect(screen.queryByTestId('item-report-p1')).toBeNull();
  });

  it('shows a variant-less line with its own picture', () => {
    renderWithProviders(
      <OrderItemsCard
        order={order({
          line_items: [line({ variant_id: '', variant_label: '', image_url: 'https://img/b.jpg' })],
        })}
      />,
    );
    expect(screen.getByText('Bowl')).toBeOnTheScreen();
    expect(screen.UNSAFE_getByType(AppImage).props.source).toEqual({ uri: 'https://img/b.jpg' });
  });

  it('heads the lines with their seller and calls the sum the order total', () => {
    renderWithProviders(
      <OrderItemsCard
        order={order({ line_items: [line({ brand_id: 'b1', brand_name: 'Acme' })] })}
      />,
    );
    expect(screen.getByText('Sold by Acme')).toBeOnTheScreen();
    expect(screen.getByText('Order total')).toBeOnTheScreen();
    expect(screen.queryByText('Total paid')).toBeNull();
  });
});
