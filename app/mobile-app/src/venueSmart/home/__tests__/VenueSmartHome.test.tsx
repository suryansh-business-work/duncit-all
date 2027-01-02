import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { VenueSmartHomeDocument } from '../queries';
import { HOME_REFRESH_MS } from '../useVenueSmartHome';
import { VenueSmartHome } from '../VenueSmartHome';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
const mockNavigate = jest.fn();
const mockGuard = jest.fn((_mode: string, open: () => void) => open());

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/usePublicFinance', () => ({ usePublicFinance: () => ({ currency: '₹' }) }));
jest.mock('@/hooks/useStudioEmailGate', () => ({
  useStudioEmailGate: () => ({ guard: mockGuard, dialog: null }),
}));
const mockNavigation = { navigate: mockNavigate };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
  useNavigation: () => mockNavigation,
}));
// The live card reads its own figures and has its own tests.
jest.mock('../../insights/VenueSmartLiveCard', () => ({ VenueSmartLiveCard: () => null }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const ALL = on(
  VENUE_SMART_FLAGS.POS,
  VENUE_SMART_FLAGS.REPORTS,
  VENUE_SMART_FLAGS.KITCHEN_ORDERS,
  VENUE_SMART_FLAGS.TABLES,
  VENUE_SMART_FLAGS.TABLE_QR,
  VENUE_SMART_FLAGS.PHONE_CAMERAS,
  VENUE_SMART_FLAGS.REPUTATION,
);
const HOME = {
  venueTodaySummary: {
    total_paise: 1234500,
    paid_orders: 7,
    average_order_paise: 176357,
    vs_previous_pct: -8,
  },
  venueOrdersBoard: { counts: { active: 3, ready: 1 } },
  venueTables: { counts: { cleaning: 2 } },
  venueCameraSources: {
    sources: [
      { id: 'c1', status: 'ONLINE' },
      { id: 'c2', status: 'OFFLINE' },
    ],
  },
};
const serve = (answer: unknown) =>
  mockRequest.mockImplementation(answerFrom(new Map([[VenueSmartHomeDocument, answer]])));
const figure = (testID: string) => screen.getByTestId(testID).props['aria-label'];
const render = () => renderWithProviders(<VenueSmartHome venueId="v1" />);

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockReset();
  mockFlags = ALL;
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('VenueSmartHome', () => {
  it('shows nothing and asks nothing without a venue', () => {
    renderWithProviders(<VenueSmartHome venueId={null} />);
    expect(screen.queryByTestId('venue-smart-home-shortcuts')).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('leaves the home as it was while Venue Smart is off', () => {
    mockFlags = undefined;
    render();
    expect(screen.queryByTestId('venue-smart-home-shortcuts')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-loading')).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('shows today’s sales against yesterday, the orders paid and the average', async () => {
    serve(HOME);
    render();
    await screen.findByTestId('venue-smart-home-sales');
    expect(figure('venue-smart-home-sales-total')).toBe('Sales: ₹12,345');
    expect(figure('venue-smart-home-sales-orders')).toBe('Paid orders: 7');
    expect(figure('venue-smart-home-sales-average')).toBe('Average order: ₹1,763.57');
    expect(screen.getByTestId('venue-smart-home-sales-trend')).toHaveTextContent(
      'Down 8% on yesterday',
    );
    // A worse day draws no rising arrow; orders and average read name first.
    expect(screen.UNSAFE_queryByProps({ name: 'trending-up' })).toBeNull();
    expect(screen.getByTestId('venue-smart-home-sales-orders')).toHaveStyle({
      flexDirection: 'column-reverse',
    });
    expect(screen.getByTestId('venue-smart-home-sales-total')).toHaveStyle({
      flexDirection: 'column',
    });
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartHomeDocument,
      { venue_id: 'v1', sales: true, orders: true, tables: true, cameras: true },
      { auth: true },
    );
  });

  it('says when the day is better than yesterday', async () => {
    serve({ ...HOME, venueTodaySummary: { ...HOME.venueTodaySummary, vs_previous_pct: 12 } });
    render();
    expect(await screen.findByTestId('venue-smart-home-sales-trend')).toHaveTextContent(
      'Up 12% on yesterday',
    );
    expect(screen.UNSAFE_getByProps({ name: 'trending-up' })).toBeTruthy();
  });

  it('lists what needs doing, and opens the orders and the tables from it', async () => {
    serve(HOME);
    render();
    fireEvent.press(await screen.findByLabelText('Orders in progress: 4'));
    fireEvent.press(screen.getByLabelText('Tables to clean: 2'));
    expect(mockNavigate.mock.calls).toEqual([['VenueSmartKitchen'], ['VenueSmartFloor']]);
    expect(mockGuard).toHaveBeenCalledWith('VENUE', expect.any(Function));
  });

  it('shows only the line with something to do, and no card when nothing waits', async () => {
    serve({ ...HOME, venueOrdersBoard: { counts: { active: 0, ready: 0 } } });
    const { unmount } = render();
    expect(await screen.findByTestId('venue-smart-home-cleaning')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-home-orders')).toBeNull();
    unmount();
    serve({ ...HOME, venueTables: { counts: { cleaning: 0 } } });
    const second = render();
    expect(await screen.findByTestId('venue-smart-home-orders')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-home-cleaning')).toBeNull();
    second.unmount();
    mockFlags = on(VENUE_SMART_FLAGS.REPORTS);
    serve({ venueTodaySummary: HOME.venueTodaySummary });
    render();
    expect(await screen.findByTestId('venue-smart-home-sales')).toBeTruthy();
    expect(screen.queryByText('Needs attention')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-cameras-online')).toBeNull();
  });

  it('says how many cameras are online, and opens them', async () => {
    serve(HOME);
    render();
    fireEvent.press(await screen.findByLabelText('1 of 2 cameras online'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartCameras');
  });

  it('asks only for what is on, and links only to it', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.POS);
    serve({ venueTables: { counts: { cleaning: 1 } } });
    render();
    expect(await screen.findByTestId('venue-smart-home-cleaning')).toBeTruthy();
    expect(mockRequest.mock.calls[0]?.[1]).toEqual({
      venue_id: 'v1',
      sales: false,
      orders: false,
      tables: true,
      cameras: false,
    });
    expect(screen.queryByTestId('venue-smart-home-sales')).toBeNull();
    expect(screen.getByTestId('venue-smart-home-menu')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-home-tableQr')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-cameras')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-reports')).toBeNull();
    expect(screen.queryByTestId('venue-smart-home-reputation')).toBeNull();
  });

  it('opens each quick link’s own screen', () => {
    serve(HOME);
    render();
    fireEvent.press(screen.getByLabelText('Menu'));
    fireEvent.press(screen.getByLabelText('Table QR'));
    fireEvent.press(screen.getByLabelText('Cameras'));
    fireEvent.press(screen.getByLabelText('Reports'));
    fireEvent.press(screen.getByLabelText('Reviews & ratings'));
    expect(mockNavigate.mock.calls).toEqual([
      ['VenueFoodMenu'],
      ['VenueSmartFloor'],
      ['VenueSmartCameras'],
      ['VenueSmartInsights'],
      ['VenueSmartReputation'],
    ]);
  });

  it('asks again every minute', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      serve(HOME);
      render();
      await screen.findByTestId('venue-smart-home-sales');
      expect(mockRequest).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(HOME_REFRESH_MS);
      });
      expect(mockRequest).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('offers Retry when the figures could not load; the links stay', async () => {
    serve(new Error('Network request failed'));
    render();
    const retry = await screen.findByTestId('venue-smart-home-retry');
    expect(screen.getByTestId('venue-smart-home-shortcuts')).toBeTruthy();
    serve(HOME);
    fireEvent.press(retry);
    await waitFor(() => expect(screen.getByTestId('venue-smart-home-sales')).toBeTruthy());
  });
});
