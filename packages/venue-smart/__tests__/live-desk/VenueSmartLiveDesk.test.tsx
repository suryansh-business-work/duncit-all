import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { KITCHEN_BOARD_POLL_MS, VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartLiveDesk } from '../../src/live-desk';
import { LIVE_DESK_REFRESH_MS } from '../../src/live-desk/useLiveDeskData';
import { list, row } from '../cameras/camerasMount';
import { appSettings, currency, footfall, NOW, sales } from '../insights/insightFixtures';
import { LIVE, makeHost, mountFloor, q, sentAs, STAY_PENDING, VENUE, type SentOperation } from '../common/floor';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { plan, table } from '../tables/tableFixtures';

const { FOOTFALL, TABLES, TABLE_QR, REPORTS, KITCHEN_ORDERS, PHONE_CAMERAS, NETWORK_CAMERAS, POS, TABLE_MONITORING } = VENUE_SMART_FLAGS;
const DESK: VenueSmartFlagKey[] = [FOOTFALL, TABLES, TABLE_QR, REPORTS, KITCHEN_ORDERS, NETWORK_CAMERAS];

const tables = plan([
  table({ id: 't-1', label: 'T1', status: 'IN_USE' }),
  table({ id: 't-2', label: 'T2', status: 'IN_USE' }),
  table({ id: 't-3', label: 'T3', status: 'AVAILABLE' }),
  table({ id: 't-4', label: 'T4', status: 'CLEANING' }),
]);

const ticket = (over: Record<string, unknown>) => ({
  id: 'k-1', source: 'POS', title: 'K-1', order_type: 'DINE_IN', table_label: 'T1', station: 'KITCHEN', status: 'NEW', age_seconds: 125, movable: true, note: null, lines: [], ...over,
});
const orders = (cards: Record<string, unknown>[] = [ticket({})], active = cards.length) =>
  q({ venueOrdersBoard: { cards, counts: { active, ready: 0, served: 0 }, oldest_active_seconds: null } });

const mount = ({ answers = {}, flags = DESK, sent = [] }: { answers?: Record<string, ScriptedAnswer>; flags?: VenueSmartFlagKey[]; sent?: SentOperation[] } = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartLiveDesk venueId={VENUE} live={LIVE} {...host} />, {
    flags,
    sent,
    answers: {
      PublicAppSettings: appSettings,
      FoodMenuCurrency: currency,
      VenueSmartSalesReport: sales(),
      VenueSmartFootfall: footfall(),
      VenueSmartTables: tables,
      VenueSmartCameras: list(),
      WebKitchenBoard: orders(),
      ...answers,
    },
  });
  return host;
};

/** Lets the pending reads settle without moving the clock. */
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));
const names = (sent: SentOperation[]) => new Set(sent.map((op) => op.name));
const DATA_OPERATIONS = ['VenueSmartFootfall', 'VenueSmartTables', 'VenueSmartSalesReport', 'WebKitchenBoard', 'VenueSmartCameras'];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Live Desk: switched on and off', () => {
  it('waits on a spinner while the flag list is still coming', async () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    await settle();
    expect(screen.getByTestId('venue-smart-live-desk-loading')).toBeInTheDocument();
  });

  it.each([[[POS]], [[TABLE_MONITORING]], [[]]])('shows the calm notice, and asks the server for nothing, while no part has its flag on (%j)', async (flags) => {
    const sent: SentOperation[] = [];
    mount({ flags, sent });
    await settle();
    expect(screen.getByTestId('venue-smart-live-desk-off')).toBeInTheDocument();
    for (const op of DATA_OPERATIONS) expect(names(sent).has(op), op).toBe(false);
  });

  it.each([
    ['footfall', [FOOTFALL], ['kpi-inside', 'kpi-visitors'], ['VenueSmartFootfall']],
    ['tables', [TABLES], ['kpi-tables', 'occupancy'], ['VenueSmartTables']],
    ['reports', [REPORTS], ['kpi-sales', 'live-sales'], ['VenueSmartSalesReport']],
    ['kitchen orders', [KITCHEN_ORDERS], ['live-orders'], ['WebKitchenBoard']],
    ['a phone camera', [PHONE_CAMERAS], ['live-card'], ['VenueSmartCameras']],
  ] as const)('with only %s on, draws just its part and asks for just its data', async (_name, flags, shown, asked) => {
    const sent: SentOperation[] = [];
    mount({ flags: [...flags], sent, answers: { VenueSmartCameras: list([row()]) } });
    await settle();
    for (const id of shown) expect(screen.getByTestId(id), id).toBeInTheDocument();
    for (const op of DATA_OPERATIONS) expect(sentAs(sent, op).length > 0, op).toBe((asked as readonly string[]).includes(op));
  });
});

describe('Live Desk: the venue right now', () => {
  it('shows the date and that the desk is live', async () => {
    mount();
    await settle();
    expect(screen.getByTestId('live-date')).toHaveTextContent('17 Dec 2026');
    expect(screen.getByTestId('live-chip')).toHaveTextContent('Live');
  });

  it('shows who is inside, the visitors, the tables in use and today’s sales', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    await settle();
    expect(screen.getByTestId('kpi-inside-value')).toHaveTextContent('5');
    expect(screen.getByTestId('kpi-visitors-value')).toHaveTextContent('9');
    expect(screen.getByTestId('kpi-tables-value')).toHaveTextContent('2 / 4');
    expect(screen.getByTestId('kpi-sales-value')).toHaveTextContent('₹4,500');
    expect(sentAs(sent, 'VenueSmartSalesReport')).toEqual([{ venue_id: VENUE, from: '2026-12-17', to: '2026-12-17', tz: 'Asia/Kolkata' }]);
    expect(sentAs(sent, 'VenueSmartFootfall')[0]).toMatchObject({ venue_id: VENUE, tz: 'Asia/Kolkata' });
  });

  it('draws each table in its status with how many are in each, and the total', async () => {
    mount();
    await settle();
    const grid = screen.getByTestId('occupancy-grid');
    expect(within(grid).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['T1', 'T2', 'T3', 'T4']);
    expect(screen.getByTestId('occupancy-table-t-1')).toHaveAttribute('title', 'Occupied');
    expect(screen.getByTestId('occupancy-count-IN_USE')).toHaveTextContent('Occupied (2)');
    expect(screen.getByTestId('occupancy-count-AVAILABLE')).toHaveTextContent('Free (1)');
    expect(screen.getByTestId('occupancy-count-CLEANING')).toHaveTextContent('(1)');
    expect(screen.getByTestId('occupancy-total')).toHaveTextContent('Total: 4');
  });

  it('opens the tables page from Table QR, and offers it only while Table QR is on', async () => {
    const host = mount();
    await settle();
    fireEvent.click(screen.getByTestId('occupancy-qr'));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'tables' });
  });

  it('has no Table QR button while Table QR is off', async () => {
    mount({ flags: [TABLES] });
    await settle();
    expect(screen.getByTestId('occupancy')).toBeInTheDocument();
    expect(screen.queryByTestId('occupancy-qr')).toBeNull();
  });

  it('says there are no tables yet when the venue has none', async () => {
    mount({ answers: { VenueSmartTables: plan([]) } });
    await settle();
    expect(screen.getByTestId('occupancy-empty')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-tables-value')).toHaveTextContent('0 / 0');
  });

  it('shows the total sold, how it moved against yesterday and how guests paid, leaving out a method that took nothing', async () => {
    mount();
    await settle();
    expect(screen.getByTestId('live-sales-total')).toHaveTextContent('₹4,500');
    expect(screen.getByTestId('live-sales-trend')).toHaveTextContent('Up 12% on yesterday');
    expect(screen.getByTestId('sales-method-UPI')).toHaveTextContent('UPI₹3,000');
    expect(screen.getByTestId('sales-method-CASH')).toHaveTextContent('Cash₹1,500');
    expect(screen.queryByTestId('sales-method-CARD')).toBeNull();
  });

  it('says nothing has sold yet when no method took money', async () => {
    mount({ answers: { VenueSmartSalesReport: sales({ total_paise: 0, by_method: [{ method: 'UPI', paise: 0 }], vs_previous_pct: null }) } });
    await settle();
    expect(screen.getByTestId('sales-none')).toBeInTheDocument();
  });
});

describe('Live Desk: orders waiting', () => {
  it('counts every active order, lists the five waiting longest, and leaves out the ones already made', async () => {
    const cards = [
      ticket({ id: 'k-1', title: 'K-1', age_seconds: 125 }),
      ticket({ id: 'k-2', title: 'K-2', age_seconds: 900, status: 'PREPARING', table_label: null }),
      ticket({ id: 'k-3', title: 'K-3', age_seconds: 10 }),
      ticket({ id: 'k-4', title: 'K-4', age_seconds: 300 }),
      ticket({ id: 'k-5', title: 'K-5', age_seconds: 400 }),
      ticket({ id: 'k-6', title: 'K-6', age_seconds: 20 }),
      ticket({ id: 'k-7', title: 'K-7', age_seconds: 5000, status: 'READY' }),
    ];
    mount({ answers: { WebKitchenBoard: orders(cards, 6) } });
    await settle();
    expect(screen.getByTestId('orders-count')).toHaveTextContent('6');
    const shown = within(screen.getByTestId('orders-list')).getAllByRole('listitem');
    expect(shown.map((item) => item.textContent)).toEqual(['K-2Counter15 min', 'K-5Table T17 min', 'K-4Table T15 min', 'K-1Table T13 min', 'K-6Table T11 min']);
    expect(screen.queryByTestId('order-k-3')).toBeNull();
    expect(screen.queryByTestId('order-k-7')).toBeNull();
  });

  it('says no orders are waiting when none is', async () => {
    mount({ answers: { WebKitchenBoard: orders([ticket({ status: 'SERVED' })], 0) } });
    await settle();
    expect(screen.getByTestId('orders-empty')).toBeInTheDocument();
    expect(screen.getByTestId('orders-count')).toHaveTextContent('0');
  });
});

describe('Live Desk: the camera', () => {
  it('shows the live camera card when a camera is running', async () => {
    mount();
    await settle();
    expect(screen.getByTestId('live-card')).toBeInTheDocument();
    expect(screen.queryByTestId('live-camera-empty')).toBeNull();
  });

  it('says no camera is running, and leads to Cameras, when there is none', async () => {
    const host = mount({ answers: { VenueSmartCameras: list([]) } });
    await settle();
    expect(screen.getByTestId('live-camera-empty')).toHaveTextContent('No camera is running');
    fireEvent.click(screen.getByTestId('live-camera-open'));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'cameras' });
  });
});

describe('Live Desk: when a read fails', () => {
  it.each([
    ['footfall', 'VenueSmartFootfall', 'kpi-inside-retry'],
    ['tables', 'VenueSmartTables', 'occupancy-retry'],
    ['sales', 'VenueSmartSalesReport', 'live-sales-retry'],
    ['orders', 'WebKitchenBoard', 'live-orders-retry'],
    ['cameras', 'VenueSmartCameras', 'live-camera-retry'],
  ])('%s: says so, keeps the rest on screen, and Try again reads it once more', async (_name, operation, retry) => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { [operation]: new Error('The server is down') } });
    await settle();
    expect(screen.getByTestId('live-desk')).toBeInTheDocument();
    const before = sentAs(sent, operation).length;
    fireEvent.click(screen.getByTestId(retry));
    await settle();
    expect(sentAs(sent, operation).length).toBeGreaterThan(before);
  });

  it('shows a failed figure as Try again, not as a zero', async () => {
    mount({ answers: { VenueSmartSalesReport: new Error('down'), VenueSmartTables: new Error('down') } });
    await settle();
    expect(screen.queryByTestId('kpi-sales-value')).toBeNull();
    expect(screen.queryByTestId('kpi-tables-value')).toBeNull();
    expect(screen.getByTestId('kpi-sales-retry')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-tables-retry')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-inside-value')).toHaveTextContent('5');
  });

  it('shows a loading figure until its first answer', async () => {
    mount({ answers: { VenueSmartFootfall: STAY_PENDING } });
    await settle();
    expect(screen.getByTestId('kpi-inside-loading')).toBeInTheDocument();
  });
});

describe('Live Desk: staying current', () => {
  it('reads the figures, tables and sales again after each interval, and not before', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    await settle();
    expect(sentAs(sent, 'VenueSmartFootfall')).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(LIVE_DESK_REFRESH_MS - 1));
    expect(sentAs(sent, 'VenueSmartFootfall')).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(sentAs(sent, 'VenueSmartFootfall')).toHaveLength(2);
    expect(sentAs(sent, 'VenueSmartTables')).toHaveLength(2);
    expect(sentAs(sent, 'VenueSmartSalesReport')).toHaveLength(2);
  });

  it('reads the waiting orders at the kitchen board’s own pace', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    await settle();
    expect(sentAs(sent, 'WebKitchenBoard')).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(KITCHEN_BOARD_POLL_MS));
    expect(sentAs(sent, 'WebKitchenBoard')).toHaveLength(2);
  });
});
