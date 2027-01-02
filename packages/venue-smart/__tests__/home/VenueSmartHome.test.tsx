import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartHome } from '../../src/home';
import { HOME_REFRESH_MS } from '../../src/home/LiveNow';
import { mountFloor, q, sentAs, serverError, STAY_PENDING, VENUE, type ScriptedResult, type SentOperation } from '../common/floor';
import { appSettings, currency, floorStats, footfall, NOW } from '../insights/insightFixtures';
import type { ScriptedAnswer } from '../pos/scriptedLink';
import { testLogger } from '../pos/render';

const { FOOTFALL, REPORTS, TABLES, TABLE_QR, POS, KITCHEN_ORDERS, REPUTATION, PHONE_CAMERAS } = VENUE_SMART_FLAGS;
const EVERYTHING = [FOOTFALL, REPORTS, TABLES, TABLE_QR, POS, KITCHEN_ORDERS, REPUTATION, PHONE_CAMERAS];

const home = (over: Record<string, unknown> = {}) =>
  q({
    venueTodaySummary: { total_paise: 450_000, paid_orders: 12, average_order_paise: 37_500, vs_previous_pct: 12.4 },
    venueOrdersBoard: { counts: { active: 3, ready: 2 } },
    venueTables: { counts: { cleaning: 1 } },
    venueCameraSources: { sources: [{ id: 'cam-1', status: 'ONLINE' }, { id: 'cam-2', status: 'OFFLINE' }] },
    ...over,
  });

const mount = ({ flags = EVERYTHING, answers = {} }: { flags?: VenueSmartFlagKey[]; answers?: Record<string, ScriptedAnswer> } = {}) => {
  const sent: SentOperation[] = [];
  const logger = testLogger();
  const onOpen = vi.fn();
  mountFloor(<VenueSmartHome venueId={VENUE} logger={logger} onOpen={onOpen} />, {
    flags,
    sent,
    answers: { PublicAppSettings: appSettings, FoodMenuCurrency: currency, VenueSmartHome: home(), VenueSmartFootfall: footfall(), VenueSmartFloorStats: floorStats(), ...answers },
  });
  return { sent, logger, onOpen };
};

/** Lets every answer already on its way arrive. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Venue Smart home', () => {
  it('shows today’s sales against yesterday', async () => {
    const { sent } = mount();
    await waitFor(() => expect(screen.getByTestId('venue-smart-home-sales-total')).toHaveTextContent('Sales₹4,500'));
    expect(screen.getByTestId('venue-smart-home-sales-orders')).toHaveTextContent('Paid orders12');
    expect(screen.getByTestId('venue-smart-home-sales-average')).toHaveTextContent('₹375');
    expect(screen.getByTestId('venue-smart-home-sales-trend')).toHaveTextContent('Up 12% on yesterday');
    expect(within(screen.getByTestId('venue-smart-home-sales-trend')).getByTestId('TrendingUpIcon')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueSmartHome')).toEqual([{ venue_id: VENUE, sales: true, orders: true, tables: true, cameras: true }]);
  });

  it('says what needs doing, and opens the page that does it', async () => {
    const { onOpen } = mount();
    const orders = await screen.findByTestId('venue-smart-home-orders');
    expect(orders).toHaveTextContent('Orders in progress: 5');
    fireEvent.click(orders);
    const cleaning = screen.getByTestId('venue-smart-home-cleaning');
    expect(cleaning).toHaveTextContent('Tables to clean: 1');
    fireEvent.click(cleaning);
    const cameras = screen.getByTestId('venue-smart-home-cameras-online');
    expect(cameras).toHaveTextContent('1 of 2 cameras online');
    fireEvent.click(cameras);
    expect(onOpen.mock.calls).toEqual([['VenueSmartKitchen'], ['VenueSmartFloor'], ['VenueSmartCameras']]);
  });

  it('keeps only the line that has something waiting', async () => {
    mount({ answers: { VenueSmartHome: home({ venueOrdersBoard: { counts: { active: 0, ready: 0 } } }) } });
    expect(await screen.findByTestId('venue-smart-home-cleaning')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-home-orders')).toBeNull();
  });

  it('keeps orders alone while no table waits to be cleaned', async () => {
    mount({ answers: { VenueSmartHome: home({ venueTables: { counts: { cleaning: 0 } } }) } });
    expect(await screen.findByTestId('venue-smart-home-orders')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-home-cleaning')).toBeNull();
  });

  it('leaves out the attention and camera cards when nothing waits and no camera is added', async () => {
    mount({ flags: [REPORTS, KITCHEN_ORDERS, PHONE_CAMERAS], answers: { VenueSmartHome: home({ venueOrdersBoard: { counts: { active: 0, ready: 0 } }, venueTables: undefined, venueCameraSources: { sources: [] } }) } });
    expect(await screen.findByTestId('venue-smart-home-sales')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-home-attention')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-cameras-card')).toBeNull();
  });

  it('opens each quick link’s page', async () => {
    const { onOpen } = mount();
    await screen.findByTestId('venue-smart-home-shortcuts');
    for (const key of ['menu', 'tableQr', 'cameras', 'reports', 'reputation']) fireEvent.click(screen.getByTestId(`venue-smart-home-${key}`));
    expect(onOpen.mock.calls.flat()).toEqual(['VenueFoodMenu', 'VenueSmartFloor', 'VenueSmartCameras', 'VenueSmartInsights', 'VenueSmartReputation']);
  });

  it('asks only for the parts whose feature is on', async () => {
    const { sent } = mount({ flags: [TABLES], answers: { VenueSmartHome: q({ venueTables: { counts: { cleaning: 2 } } }) } });
    expect(await screen.findByTestId('venue-smart-home-cleaning')).toHaveTextContent('Tables to clean: 2');
    expect(sentAs(sent, 'VenueSmartHome')).toEqual([{ venue_id: VENUE, sales: false, orders: false, tables: true, cameras: false }]);
    expect(screen.queryByTestId('venue-smart-home-sales')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-shortcuts')).toBeNull();
    expect(screen.queryByTestId('venue-smart-live-card')).toBeNull();
  });

  it('shows and asks nothing while Venue Smart is off', async () => {
    const { sent } = mount({ flags: [] });
    await settle();
    expect(screen.queryByTestId(/^venue-smart/)).toBeNull();
    expect(sent.map((op) => op.name)).not.toContain('VenueSmartHome');
  });

  it('waits on a spinner, and offers a retry when the read fails', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'The home is down');
    mount({ answers: { VenueSmartHome: () => answer } });
    expect(await screen.findByTestId('venue-smart-home-error')).toHaveTextContent('The home is down');
    answer = home();
    fireEvent.click(screen.getByTestId('venue-smart-home-retry'));
    expect(await screen.findByTestId('venue-smart-home-sales')).toBeInTheDocument();
  });

  it('shows it is still loading until the first answer', async () => {
    mount({ answers: { VenueSmartHome: STAY_PENDING } });
    expect(await screen.findByTestId('venue-smart-home-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-home-sales')).toBeNull();
  });
});

describe('Venue Smart home: live now', () => {
  it('counts the people inside, today’s visitors and the tables in use', async () => {
    const { sent } = mount();
    expect(await screen.findByTestId('venue-smart-live-inside')).toHaveTextContent('5');
    expect(screen.getByTestId('venue-smart-live-in')).toHaveTextContent('9');
    expect(await screen.findByTestId('venue-smart-live-tables')).toHaveTextContent('3 of 10');
    await waitFor(() => expect(sentAs(sent, 'VenueSmartFloorStats').at(-1)).toMatchObject({ venue_id: VENUE, from: '2026-12-16T18:30:00.000Z' }));
  });

  it('shows visitors alone while the reports are off', async () => {
    const { sent } = mount({ flags: [FOOTFALL] });
    expect(await screen.findByTestId('venue-smart-live-inside')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-live-tables')).toBeNull();
    expect(sent.map((op) => op.name)).not.toContain('VenueSmartFloorStats');
  });

  it('shows the tables alone while counting is off', async () => {
    const { sent } = mount({ flags: [REPORTS, TABLES] });
    expect(await screen.findByTestId('venue-smart-live-tables')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-smart-live-inside')).toBeNull();
    expect(sent.map((op) => op.name)).not.toContain('VenueSmartFootfall');
  });

  it('offers a retry for each figure that failed', async () => {
    const failed = { footfall: true, floor: true };
    mount({
      answers: {
        VenueSmartFootfall: () => (failed.footfall ? serverError('INTERNAL', 'No count') : footfall()),
        VenueSmartFloorStats: () => (failed.floor ? serverError('INTERNAL', 'No tables') : floorStats()),
      },
    });
    expect(await screen.findByTestId('venue-smart-live-footfall-error')).toHaveTextContent('No count');
    expect(await screen.findByTestId('venue-smart-live-floor-error')).toHaveTextContent('No tables');
    failed.footfall = false;
    failed.floor = false;
    fireEvent.click(screen.getByTestId('venue-smart-live-footfall-retry'));
    fireEvent.click(screen.getByTestId('venue-smart-live-floor-retry'));
    expect(await screen.findByTestId('venue-smart-live-inside')).toBeInTheDocument();
    expect(await screen.findByTestId('venue-smart-live-tables')).toBeInTheDocument();
  });

  it('reads every part again a minute later', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'], now: NOW });
    const { sent } = mount();
    const asked = () => ['VenueSmartHome', 'VenueSmartFootfall', 'VenueSmartFloorStats'].map((name) => sentAs(sent, name).length);
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    const first = asked();
    expect(first).toEqual([1, 1, 1]);
    await act(() => vi.advanceTimersByTimeAsync(HOME_REFRESH_MS));
    expect(asked()).toEqual(first.map((count) => count + 1));
  });
});
