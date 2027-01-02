import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { LIVE_DESK_REFRESH_MS, VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom, DOOR_CAMERA, featureOff } from '../../cameras/__fixtures__/cameras';
import { VenueSmartCamerasDocument } from '../../cameras/queries';
import { VenueSmartFootfallDocument, VenueSmartSalesReportDocument } from '../../insights/queries';
import { VenueSmartOrdersBoardDocument } from '../../orders/queries';
import { VenueSmartTablesDocument } from '../../tables/queries';
import { LiveDeskScreen } from '../LiveDeskScreen';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/usePublicFinance', () => ({ usePublicFinance: () => ({ currency: '₹' }) }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const table = (id: string, label: string, status: string) => ({
  id,
  label,
  area: '',
  floor: 'Ground',
  seats: 4,
  status,
  status_changed_at: null,
  status_source: 'MANUAL',
});
const order = (id: string, status: string, age_seconds: number, table_label: string | null) => ({
  id,
  title: `KOT ${id}`,
  status,
  age_seconds,
  table_label,
});

const FOOTFALL = {
  venueFootfall: {
    total_in: 120,
    total_out: 97,
    inside_now: 23,
    hourly: [],
    peak_hour: null,
    gaps: [],
    stale: false,
  },
};
const TABLES = {
  venueTables: {
    floors: ['Ground'],
    tables: [
      table('t1', 'T1', 'IN_USE'),
      table('t2', 'T2', 'AVAILABLE'),
      table('t3', 'T3', 'IN_USE'),
    ],
  },
};
const ORDERS = {
  venueOrdersBoard: {
    cards: [
      order('1', 'NEW', 30, null),
      order('2', 'READY', 2000, 'T9'),
      order('3', 'PREPARING', 601, 'T1'),
      ...['4', '5', '6', '7'].map((id) => order(id, 'NEW', 10, 'T2')),
    ],
  },
};
const SALES = {
  venueSalesReport: {
    total_paise: 1000000,
    refunds_paise: 0,
    paid_orders: 7,
    average_order_paise: 142857,
    vs_previous_pct: 12,
    by_method: [
      { method: 'UPI', paise: 750000 },
      { method: 'CASH', paise: 250000 },
      { method: 'CARD', paise: 0 },
    ],
  },
};
const CAMERAS = { venueCameraSources: { sources: [DOOR_CAMERA] } };
const NO_CAMERAS = { venueCameraSources: { sources: [] } };

const serve = (...answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map<unknown, unknown>(answers)));
const asked = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const open = (...keys: string[]) => {
  mockFlags = on(...keys);
  renderWithProviders(<LiveDeskScreen />);
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Live Desk', () => {
  it('is switched off, and asks for nothing, while none of its parts is on', () => {
    open(VENUE_SMART_FLAGS.POS);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('shows how many guests are inside and came in today, and only that while only counting is on', async () => {
    serve([VenueSmartFootfallDocument, FOOTFALL]);
    open(VENUE_SMART_FLAGS.FOOTFALL);
    expect((await screen.findByTestId('live-desk-inside')).props['aria-label']).toBe(
      'People inside: 23',
    );
    expect(screen.getByTestId('live-desk-visitors').props['aria-label']).toBe(
      'Visitors today: 120',
    );
    expect(screen.getByTestId('live-desk-header')).toHaveTextContent(/Live$/);
    for (const part of ['tables', 'orders', 'sales', 'camera-empty'])
      expect(screen.queryByTestId(`live-desk-${part}`)).toBeNull();
    for (const doc of [
      VenueSmartTablesDocument,
      VenueSmartOrdersBoardDocument,
      VenueSmartSalesReportDocument,
      VenueSmartCamerasDocument,
    ])
      expect(asked(doc)).toHaveLength(0);
  });

  it('draws every table with its status in words, how many are in use, and leads to the table QR', async () => {
    serve([VenueSmartTablesDocument, TABLES]);
    open(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.TABLE_QR);
    expect((await screen.findByTestId('live-desk-table-t1')).props['aria-label']).toMatch(/^T1, ./);
    // The status colour is the box's top edge.
    expect(screen.getByTestId('live-desk-table-t1')).toHaveStyle({ borderTopWidth: 4 });
    expect(screen.getByTestId('live-desk-table-t2').props['aria-label']).not.toBe(
      screen.getByTestId('live-desk-table-t1').props['aria-label'].replace('T1', 'T2'),
    );
    expect(screen.getByTestId('live-desk-tables-used')).toHaveTextContent('2 / 3');
    expect(screen.getByTestId('tables-count-IN_USE')).toHaveTextContent(/2/);
    fireEvent.press(screen.getByTestId('live-desk-table-qr'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartFloor');
  });

  it('says there are no tables yet, and offers no QR while table QR is off', async () => {
    serve([VenueSmartTablesDocument, { venueTables: { floors: [], tables: [] } }]);
    open(VENUE_SMART_FLAGS.TABLES);
    expect(await screen.findByTestId('live-desk-tables-empty')).toBeTruthy();
    expect(screen.queryByTestId('live-desk-tables-used')).toBeNull();
    expect(screen.queryByTestId('live-desk-table-qr')).toBeNull();
  });

  it('lists the five orders that waited longest, and counts every waiting one', async () => {
    serve([VenueSmartOrdersBoardDocument, ORDERS]);
    open(VENUE_SMART_FLAGS.KITCHEN_ORDERS);
    expect(await screen.findByTestId('live-desk-orders-count')).toHaveTextContent('6');
    const rows = screen.getAllByTestId(/^live-desk-order-/);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('KOT 3Table T111 min');
    expect(rows[1]).toHaveTextContent('KOT 1Counter1 min');
    expect(screen.queryByTestId('live-desk-order-2')).toBeNull();
  });

  it('says when no order waits', async () => {
    serve([VenueSmartOrdersBoardDocument, { venueOrdersBoard: { cards: [] } }]);
    open(VENUE_SMART_FLAGS.KITCHEN_ORDERS);
    expect(await screen.findByText('No orders waiting.')).toBeTruthy();
    expect(screen.queryByTestId('live-desk-orders-count')).toBeNull();
  });

  it('shows today’s sales, how they moved, and how guests paid', async () => {
    serve([VenueSmartSalesReportDocument, SALES]);
    open(VENUE_SMART_FLAGS.REPORTS);
    expect(await screen.findByTestId('live-desk-sales-total')).toHaveTextContent('₹10,000');
    expect(screen.getByTestId('live-desk-sales-trend')).toHaveTextContent(/12.*yesterday/);
    expect(screen.getByTestId('live-desk-sales-UPI')).toHaveTextContent(/₹7,500$/);
    expect(screen.getByTestId('live-desk-sales-CASH')).toHaveTextContent(/₹2,500$/);
    expect(screen.queryByTestId('live-desk-sales-CARD')).toBeNull();
  });

  it('says when nothing has sold today', async () => {
    const quiet = {
      ...SALES.venueSalesReport,
      total_paise: 0,
      vs_previous_pct: null,
      by_method: [],
    };
    serve([VenueSmartSalesReportDocument, { venueSalesReport: quiet }]);
    open(VENUE_SMART_FLAGS.REPORTS);
    expect(await screen.findByText('No sales yet today.')).toBeTruthy();
  });

  it('plays the venue’s live camera', async () => {
    serve([VenueSmartCamerasDocument, CAMERAS]);
    open(VENUE_SMART_FLAGS.PHONE_CAMERAS);
    expect(await screen.findByTestId('venue-smart-live')).toBeTruthy();
    expect(screen.queryByTestId('live-desk-camera-empty')).toBeNull();
  });

  it('leads to Cameras while the venue has none', async () => {
    serve([VenueSmartCamerasDocument, NO_CAMERAS]);
    open(VENUE_SMART_FLAGS.NETWORK_CAMERAS);
    fireEvent.press(await screen.findByTestId('live-desk-camera-open'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartCameras');
  });

  it('offers Retry on the part that failed, and only on that part', async () => {
    serve([VenueSmartFootfallDocument, FOOTFALL], [VenueSmartTablesDocument, new Error('down')]);
    open(VENUE_SMART_FLAGS.FOOTFALL, VENUE_SMART_FLAGS.TABLES);
    expect(await screen.findByTestId('live-desk-inside')).toBeTruthy();
    const retry = await screen.findByTestId('live-desk-tables-retry');
    serve([VenueSmartFootfallDocument, FOOTFALL], [VenueSmartTablesDocument, TABLES]);
    fireEvent.press(retry);
    expect(await screen.findByTestId('live-desk-table-t1')).toBeTruthy();
  });

  it('says a part is switched off when the server does', async () => {
    serve([VenueSmartTablesDocument, featureOff()]);
    open(VENUE_SMART_FLAGS.TABLES);
    expect(await screen.findByText('This is switched off')).toBeTruthy();
  });

  it('reads itself again while open, and keeps the last figures when that read fails', async () => {
    jest.useFakeTimers();
    try {
      serve([VenueSmartFootfallDocument, FOOTFALL]);
      open(VENUE_SMART_FLAGS.FOOTFALL);
      const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
      await pass(0);
      expect(asked(VenueSmartFootfallDocument)).toHaveLength(1);
      const busier = { venueFootfall: { ...FOOTFALL.venueFootfall, inside_now: 31 } };
      serve([VenueSmartFootfallDocument, busier]);
      await pass(LIVE_DESK_REFRESH_MS);
      expect(asked(VenueSmartFootfallDocument)).toHaveLength(2);
      expect(screen.getByTestId('live-desk-inside').props['aria-label']).toBe('People inside: 31');
      serve([VenueSmartFootfallDocument, new Error('down')]);
      await pass(LIVE_DESK_REFRESH_MS);
      expect(asked(VenueSmartFootfallDocument)).toHaveLength(3);
      expect(screen.getByTestId('live-desk-inside').props['aria-label']).toBe('People inside: 31');
      expect(screen.queryByTestId('live-desk-guests-error')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
