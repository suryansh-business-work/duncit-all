import { Animated } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { motion } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenueFoodStation,
  VenueKotStatus,
  VenueOrdersBoardSource,
  VenuePosOrderType,
} from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import type { BoardCard } from '../boardModel';
import { VenueSmartKitchenScreen } from '../../shared/VenueSmartEntryScreens';
import { ORDERS_SCREENS } from '../routes';
import { SetVenueSmartKotStatusDocument, VenueSmartOrdersBoardDocument } from '../queries';

type Handler = (vars: Record<string, unknown>) => unknown;
const mockRoutes = new Map<unknown, Handler>();
const mockRequest = jest.fn((doc: unknown, vars: Record<string, unknown>) => {
  const handler = mockRoutes.get(doc);
  return handler ? Promise.resolve().then(() => handler(vars)) : new Promise(() => undefined);
});
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (doc: unknown, vars: Record<string, unknown>) => mockRequest(doc, vars),
}));

let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
let mockVenue: { venueId: string | null; isLoading: boolean };
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockVenue }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useIsFocused: () => true,
}));

const ticket = (over: Partial<BoardCard> = {}): BoardCard => ({
  id: 'k1',
  source: VenueOrdersBoardSource.Pos,
  title: 'KOT 061',
  order_type: VenuePosOrderType.DineIn,
  table_label: 'Table 05',
  station: VenueFoodStation.Kitchen,
  status: VenueKotStatus.New,
  placed_at: '2026-12-17T09:00:00.000Z',
  age_seconds: 480,
  movable: true,
  note: null,
  lines: [{ name: 'Iced latte', size: null, modifiers: [], note: null, qty: 2 }],
  ...over,
});
const qrOrder = (over: Partial<BoardCard> = {}) =>
  ticket({
    id: 'q1',
    source: VenueOrdersBoardSource.Qr,
    title: 'F-104',
    order_type: null,
    table_label: null,
    station: null,
    movable: false,
    ...over,
  });

/** Each board read answers the next list; the last one repeats. */
const boards = (...lists: (BoardCard[] | Error)[]) => {
  let at = 0;
  mockRoutes.set(VenueSmartOrdersBoardDocument, () => {
    const next = lists[Math.min(at, lists.length - 1)];
    at += 1;
    if (next instanceof Error) throw next;
    return { venueOrdersBoard: { cards: next } };
  });
};
const boardCalls = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartOrdersBoardDocument);
const moveCalls = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === SetVenueSmartKotStatusDocument);

let mockWarn: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockRoutes.clear();
  mockWarn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = [{ key: VENUE_SMART_FLAGS.KITCHEN_ORDERS, enabled: true }];
  mockVenue = { venueId: 'v1', isLoading: false };
});

const show = () => renderWithProviders(<VenueSmartKitchenScreen />);

describe('Orders tab around the board', () => {
  it('shows the switched-off note and asks for nothing while Kitchen orders is off', () => {
    mockFlags = [];
    show();
    expect(screen.getByTestId('venue-smart-off')).toBeTruthy();
    expect(boardCalls()).toHaveLength(0);
  });

  it('waits for the venue list, then asks for a venue when there is none', () => {
    mockVenue = { venueId: null, isLoading: true };
    const view = show();
    expect(screen.getByTestId('orders-venue-loading')).toBeTruthy();
    mockVenue = { venueId: null, isLoading: false };
    view.rerender(<VenueSmartKitchenScreen />);
    expect(screen.getByText('Add a venue first to see its orders.')).toBeTruthy();
    expect(boardCalls()).toHaveLength(0);
  });

  it('shows a spinner until the board comes', () => {
    show();
    expect(screen.getByTestId('orders-loading')).toBeTruthy();
    expect(screen.getByText('Orders')).toBeTruthy();
  });

  it('shows a plain error with Retry when the board does not load, and the board after Retry', async () => {
    boards(new Error('down'), [ticket()]);
    show();
    expect(await screen.findByText('Your orders did not load.')).toBeTruthy();
    fireEvent.press(within(screen.getByTestId('orders-failed-retry')).getByText('Try again'));
    expect(await screen.findByText('Table 05')).toBeTruthy();
  });

  it('shows the switched-off note when the server says Kitchen orders is off', async () => {
    boards(new ApiError('off', 200, { code: 'FEATURE_DISABLED' }));
    show();
    expect(await screen.findByTestId('venue-smart-off')).toBeTruthy();
  });
});

describe('Orders board lists', () => {
  it('keeps everything on the one board: its only screen is the board itself', () => {
    expect(ORDERS_SCREENS).toEqual({ VenueSmartKitchen: VenueSmartKitchenScreen });
  });

  it('brings the tickets in one after another', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    boards([ticket(), ticket({ id: 'k2' })]);
    show();
    await screen.findByTestId('order-card-k2');
    const delays = timing.mock.calls
      .map(([, config]) => config)
      .filter((config) => config.duration === motion.base && config.useNativeDriver)
      .map((config) => config.delay);
    expect(delays).toEqual(expect.arrayContaining([0, motion.stagger]));
    timing.mockRestore();
  });

  it('shows an active ticket with every dish detail and its one next step', async () => {
    boards([
      ticket({
        lines: [
          {
            name: 'Cappuccino',
            size: 'Regular',
            modifiers: ['Oat milk'],
            note: 'No sugar',
            qty: 2,
          },
          { name: 'Croissant', size: null, modifiers: [], note: null, qty: 1 },
        ],
      }),
    ]);
    show();
    expect(await screen.findByText('Table 05')).toBeTruthy();
    const card = screen.getByTestId('order-card-k1');
    expect(within(card).getByText('New')).toBeTruthy();
    expect(within(card).getByText('KOT 061 · Kitchen · Waiting 8m')).toBeTruthy();
    expect(within(card).getByText('Cappuccino')).toBeTruthy();
    expect(within(card).getByText('Regular · Oat milk')).toBeTruthy();
    expect(within(card).getByText('No sugar')).toBeTruthy();
    expect(within(card).getByText('Croissant')).toBeTruthy();
    expect(within(card).getByText('1×')).toBeTruthy();
    expect(within(screen.getByTestId('order-move-k1')).getByText('Start preparing')).toBeTruthy();
    expect(screen.getByLabelText('Active, 1 orders')).toBeTruthy();
    expect(screen.getByLabelText('Ready, 0 orders')).toBeTruthy();
    expect(screen.queryByText('Guest QR order. Move it on the food orders screen.')).toBeNull();
  });

  it("shows the whole order's note under its dishes", async () => {
    boards([ticket({ note: 'Serve everything together' }), ticket({ id: 'k2' })]);
    show();
    const note = await screen.findByTestId('order-note-k1');
    expect(within(note).getByText('Note: Serve everything together')).toBeTruthy();
    const parts = screen.getAllByTestId(/^order-(line|note)-k1/).map((part) => part.props.testID);
    expect(parts.at(-1)).toBe('order-note-k1');
    expect(screen.getByLabelText('Note: Serve everything together')).toBeTruthy();
    expect(screen.queryByTestId('order-note-k2')).toBeNull();
  });

  it('shows a guest QR order read-only, with where it moves instead', async () => {
    boards([qrOrder({ status: VenueKotStatus.Preparing })]);
    show();
    expect(await screen.findByText('QR order')).toBeTruthy();
    expect(screen.getByText('Guest QR order. Move it on the food orders screen.')).toBeTruthy();
    expect(screen.getByTestId('order-qr-note-q1')).toBeTruthy();
    expect(screen.getByText('F-104 · Waiting 8m')).toBeTruthy();
    expect(screen.queryByTestId('order-move-q1')).toBeNull();
  });

  it('names a takeaway by its order type, and keeps each list apart', async () => {
    boards([
      ticket({
        id: 'k1',
        table_label: null,
        order_type: VenuePosOrderType.Takeaway,
        status: VenueKotStatus.Ready,
      }),
      qrOrder({ status: VenueKotStatus.Served }),
    ]);
    show();
    expect(await screen.findByText('No orders to make')).toBeTruthy();
    expect(screen.getByText('New orders show up here by themselves.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('orders-tab-ready'));
    expect(screen.getByText('Takeaway')).toBeTruthy();
    expect(within(screen.getByTestId('order-move-k1')).getByText('Mark served')).toBeTruthy();
    expect(screen.getByTestId('orders-tab-ready').props['aria-selected']).toBe(true);
    fireEvent.press(screen.getByTestId('orders-tab-served'));
    const served = screen.getByTestId('order-card-q1');
    expect(within(served).getByText(/^F-104 · Came in at /)).toBeTruthy();
    expect(
      within(served).queryByText('Guest QR order. Move it on the food orders screen.'),
    ).toBeNull();
  });

  it('says so when a list is empty, with the hint only on Active', async () => {
    boards([]);
    show();
    expect(await screen.findByText('No orders to make')).toBeTruthy();
    fireEvent.press(screen.getByTestId('orders-tab-ready'));
    expect(screen.getByText('Nothing waiting to be served')).toBeTruthy();
    expect(screen.queryByText('New orders show up here by themselves.')).toBeNull();
    fireEvent.press(screen.getByTestId('orders-tab-served'));
    expect(screen.getByText('Nothing served yet today')).toBeTruthy();
  });
});

describe('Station chips', () => {
  const kitchen = ticket({ id: 'k1', table_label: 'Table 01' });
  const bar = ticket({
    id: 'k2',
    table_label: 'Table 02',
    title: 'KOT 062',
    station: VenueFoodStation.Bar,
  });
  const guest = qrOrder({ table_label: 'Table 03' });

  it('stays hidden while the tickets name one station', async () => {
    boards([kitchen, guest]);
    show();
    expect(await screen.findByText('Table 01')).toBeTruthy();
    expect(screen.queryByTestId('orders-station-all')).toBeNull();
  });

  it('shows one station and the QR orders, with the counts of what is shown', async () => {
    boards([kitchen, bar, guest]);
    show();
    expect(await screen.findByText('Table 01')).toBeTruthy();
    expect(screen.getByLabelText('Active, 3 orders')).toBeTruthy();
    fireEvent.press(screen.getByTestId('orders-station-BAR'));
    expect(screen.getByTestId('orders-station-BAR').props['aria-selected']).toBe(true);
    expect(screen.queryByText('Table 01')).toBeNull();
    expect(screen.getByText('Table 02')).toBeTruthy();
    expect(screen.getByText('Table 03')).toBeTruthy();
    expect(screen.getByLabelText('Active, 2 orders')).toBeTruthy();
    fireEvent.press(screen.getByTestId('orders-station-all'));
    expect(screen.getByText('Table 01')).toBeTruthy();
  });

  it('falls back to every station when the picked one leaves the board', async () => {
    boards(
      [kitchen, bar],
      [kitchen, { ...bar, status: VenueKotStatus.Preparing, station: VenueFoodStation.Kitchen }],
    );
    mockRoutes.set(SetVenueSmartKotStatusDocument, () => ({
      setVenueKotStatus: { id: 'k2', status: 'PREPARING' },
    }));
    show();
    expect(await screen.findByText('Table 01')).toBeTruthy();
    fireEvent.press(screen.getByTestId('orders-station-BAR'));
    fireEvent.press(within(screen.getByTestId('order-move-k2')).getByText('Start preparing'));
    expect(await screen.findByText('Table 01')).toBeTruthy();
    expect(screen.queryByTestId('orders-station-all')).toBeNull();
  });
});

describe('Moving a ticket', () => {
  it('moves it one step forward as the owner and reads the board again', async () => {
    boards([ticket()], [ticket({ status: VenueKotStatus.Preparing })]);
    mockRoutes.set(SetVenueSmartKotStatusDocument, () => ({
      setVenueKotStatus: { id: 'k1', status: 'PREPARING' },
    }));
    show();
    fireEvent.press(
      within(await screen.findByTestId('order-move-k1')).getByText('Start preparing'),
    );
    expect(await screen.findByText('Mark ready')).toBeTruthy();
    expect(moveCalls()[0]?.[1]).toEqual({
      kot_id: 'k1',
      status: VenueKotStatus.Preparing,
      deviceSession: undefined,
    });
    expect(boardCalls()).toHaveLength(2);
    expect(within(screen.getByTestId('order-card-k1')).getByText('Preparing')).toBeTruthy();
  });

  it('holds the other buttons while one move is with the server', async () => {
    boards([ticket(), ticket({ id: 'k2', table_label: 'Table 06' })]);
    show();
    fireEvent.press(
      within(await screen.findByTestId('order-move-k1')).getByText('Start preparing'),
    );
    await waitFor(() => expect(screen.getByTestId('order-move-k2')).toBeDisabled());
    expect(moveCalls()).toHaveLength(1);
  });

  it('says so and refreshes when someone else already moved it', async () => {
    boards([ticket()], [ticket({ status: VenueKotStatus.Ready })]);
    mockRoutes.set(SetVenueSmartKotStatusDocument, () => {
      throw new ApiError('This ticket has already moved past that step', 200, {
        code: 'POS_CONFLICT',
      });
    });
    show();
    fireEvent.press(
      within(await screen.findByTestId('order-move-k1')).getByText('Start preparing'),
    );
    expect(await screen.findByTestId('orders-move-error')).toHaveTextContent(
      'Table 05 · KOT 061 was already moved by someone else. The board is up to date now.',
    );
    expect(boardCalls()).toHaveLength(2);
    expect(screen.queryByTestId('order-card-k1')).toBeNull();
    fireEvent.press(screen.getByTestId('orders-tab-ready'));
    expect(within(screen.getByTestId('order-move-k1')).getByText('Mark served')).toBeTruthy();
    expect(mockWarn).toHaveBeenCalledWith('venue-smart-orders', 'moveTicket', {
      code: 'POS_CONFLICT',
      message: 'This ticket has already moved past that step',
      to: VenueKotStatus.Preparing,
    });
  });

  it('asks to try again when a move fails, and keeps the board as it was', async () => {
    boards([ticket()]);
    mockRoutes.set(SetVenueSmartKotStatusDocument, () => {
      throw new Error('offline');
    });
    show();
    fireEvent.press(
      within(await screen.findByTestId('order-move-k1')).getByText('Start preparing'),
    );
    expect(await screen.findByText('Table 05 · KOT 061 did not move. Try again.')).toBeTruthy();
    expect(boardCalls()).toHaveLength(1);
    expect(screen.getByText('Start preparing')).toBeTruthy();
  });

  it('keeps the last board under a plain note when the refresh after a move fails', async () => {
    boards([ticket()], new Error('down'), [ticket({ status: VenueKotStatus.Preparing })]);
    mockRoutes.set(SetVenueSmartKotStatusDocument, () => ({
      setVenueKotStatus: { id: 'k1', status: 'PREPARING' },
    }));
    show();
    fireEvent.press(
      within(await screen.findByTestId('order-move-k1')).getByText('Start preparing'),
    );
    expect(
      await screen.findByText('The board could not refresh. These may be out of date.'),
    ).toBeTruthy();
    expect(screen.getByText('Table 05')).toBeTruthy();
    fireEvent.press(within(screen.getByTestId('orders-stale-retry')).getByText('Try again'));
    expect(await screen.findByText('Mark ready')).toBeTruthy();
    expect(screen.queryByTestId('orders-stale')).toBeNull();
  });
});
