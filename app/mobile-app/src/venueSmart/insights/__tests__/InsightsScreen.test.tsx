import { Share } from 'react-native';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom, featureOff } from '../../cameras/__fixtures__/cameras';
import { InsightsScreen } from '../InsightsScreen';
import {
  VenueSmartFloorStatsDocument,
  VenueSmartFootfallDocument,
  VenueSmartSalesReportDocument,
} from '../queries';

const mockRequest = jest.fn();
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
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const hour = (local_hour: number, count: number) => ({ local_hour, in: count });
const FOOTFALL = {
  venueFootfall: {
    total_in: 120,
    total_out: 97,
    inside_now: 23,
    hourly: [hour(19, 30), hour(21, 10), hour(19, 12)],
    peak_hour: { hour: '2026-12-17T13:30:00Z', in: 42 },
    gaps: [{ from: '2026-12-17T09:40:00Z', to: '2026-12-17T09:55:00Z' }],
    stale: true,
  },
};
const QUIET = {
  venueFootfall: {
    total_in: 0,
    total_out: 0,
    inside_now: 0,
    hourly: [],
    peak_hour: null,
    gaps: [],
    stale: false,
  },
};
const FLOOR = {
  venueFloorStats: { average_stay_minutes: 42, visits: 18, tables_in_use: 3, total_tables: 8 },
};
const SALES = {
  venueSalesReport: {
    total_paise: 1234500,
    refunds_paise: 0,
    paid_orders: 7,
    average_order_paise: 176357,
    vs_previous_pct: 12.4,
    by_method: [{ method: 'UPI', paise: 1234500 }],
  },
};
/** Every read answers: sales as SALES unless given, the rest as listed. */
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(
    answerFrom(new Map([[VenueSmartSalesReportDocument, SALES], ...answers])),
  );
const asked = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const figure = (testID: string) => screen.getByTestId(testID).props['aria-label'];

beforeEach(() => {
  mockRequest.mockReset();
  mockFlags = on(VENUE_SMART_FLAGS.REPORTS, VENUE_SMART_FLAGS.FOOTFALL, VENUE_SMART_FLAGS.TABLES);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Reports', () => {
  it('is switched off while reports are off', () => {
    mockFlags = on(VENUE_SMART_FLAGS.FOOTFALL);
    renderWithProviders(<InsightsScreen />);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('shows today’s visitors, the busiest hour, an hourly chart, camera gaps and the tables', async () => {
    serve([
      [VenueSmartFootfallDocument, FOOTFALL],
      [VenueSmartFloorStatsDocument, FLOOR],
    ]);
    renderWithProviders(<InsightsScreen />);
    await screen.findByTestId('venue-smart-footfall-in');
    expect(figure('venue-smart-footfall-in')).toBe('Came in: 120');
    expect(figure('venue-smart-footfall-out')).toBe('Went out: 97');
    expect(figure('venue-smart-footfall-inside')).toBe('Inside now: 23');
    expect(screen.getByTestId('venue-smart-footfall-peak')).toHaveTextContent(
      /^Busiest hour: .+, 42 came in$/,
    );
    expect(screen.getByTestId('venue-smart-footfall-chart').props['aria-label']).toBe(
      '19 42, 20 0, 21 10',
    );
    expect(
      within(screen.getByTestId('venue-smart-footfall-gaps')).getByText(
        /^Counts may be short between .+ and .+\. The camera was offline\.$/,
      ),
    ).toBeTruthy();
    expect(await screen.findByTestId('venue-smart-floor-in-use')).toBeTruthy();
    expect(figure('venue-smart-floor-in-use')).toBe('In use now: 3 of 8');
    expect(figure('venue-smart-floor-visits')).toBe('Visits: 18');
    expect(figure('venue-smart-floor-stay')).toBe('Average stay: 42 min');
    const [, footfallVars] =
      mockRequest.mock.calls.find(([doc]) => doc === VenueSmartFootfallDocument) ?? [];
    expect(footfallVars).toEqual({
      venue_id: 'v1',
      from: expect.any(String),
      to: expect.any(String),
      tz: expect.any(String),
    });
    expect(Date.parse(footfallVars.to) - Date.parse(footfallVars.from)).toBeLessThanOrEqual(
      86_400_000,
    );
  });

  it('says so plainly on a day with no visitors and no finished stays', async () => {
    serve([
      [VenueSmartFootfallDocument, QUIET],
      [
        VenueSmartFloorStatsDocument,
        { venueFloorStats: { ...FLOOR.venueFloorStats, average_stay_minutes: null } },
      ],
    ]);
    renderWithProviders(<InsightsScreen />);
    expect(await screen.findByText('No visitors counted in this period.')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-footfall-chart')).toBeNull();
    expect(screen.queryByTestId('venue-smart-footfall-gaps')).toBeNull();
    expect(await screen.findByText('None yet')).toBeTruthy();
  });

  it('reads the tables card for table watching alone, with no visitors card', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.REPORTS, VENUE_SMART_FLAGS.TABLE_MONITORING);
    serve([[VenueSmartFloorStatsDocument, FLOOR]]);
    renderWithProviders(<InsightsScreen />);
    expect(await screen.findByTestId('venue-smart-floor-visits')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-footfall')).toBeNull();
    expect(asked(VenueSmartFootfallDocument)).toHaveLength(0);
  });

  it('shows today’s sales against yesterday, alone while neither counting nor tables are on', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.REPORTS);
    serve([]);
    renderWithProviders(<InsightsScreen />);
    await screen.findByTestId('venue-smart-sales-total');
    expect(figure('venue-smart-sales-total')).toBe('Sales: ₹12,345');
    expect(figure('venue-smart-sales-orders')).toBe('Paid orders: 7');
    expect(figure('venue-smart-sales-average')).toBe('Average order: ₹1,763.57');
    expect(screen.getByTestId('venue-smart-sales-trend')).toHaveTextContent('Up 12% on yesterday');
    const [, vars] = asked(VenueSmartSalesReportDocument)[0] ?? [];
    expect(vars).toEqual({
      venue_id: 'v1',
      from: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
      to: vars.from,
      tz: expect.any(String),
    });
    expect(asked(VenueSmartFootfallDocument)).toHaveLength(0);
    expect(asked(VenueSmartFloorStatsDocument)).toHaveLength(0);
  });

  it('compares a longer period with the days before it', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.REPORTS);
    serve([]);
    renderWithProviders(<InsightsScreen />);
    await screen.findByText('Up 12% on yesterday');
    fireEvent.press(screen.getByTestId('dashboard-period-LAST_3_MONTHS'));
    expect(await screen.findByText('Up 12% on the days before')).toBeTruthy();
    await waitFor(() => expect(asked(VenueSmartSalesReportDocument)).toHaveLength(2));
  });

  it('shares the whole report through the phone’s share sheet', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    serve([
      [VenueSmartFootfallDocument, FOOTFALL],
      [VenueSmartFloorStatsDocument, FLOOR],
    ]);
    renderWithProviders(<InsightsScreen />);
    fireEvent.press(await screen.findByText('Share report'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const { message } = share.mock.calls[0]?.[0] as { message: string };
    const lines = message.split('\n');
    expect(lines[0]).toMatch(/^Report for \S.*\d{4}$/);
    expect(lines[0]).not.toContain(' to ');
    expect(lines.slice(1)).toEqual([
      '',
      'Sales: ₹12,345',
      'Paid orders: 7',
      'Average order: ₹1,763.57',
      'UPI: ₹12,345',
      'Refunds: ₹0',
      'Came in: 120',
      'Went out: 97',
      'Visits: 18',
      'Average stay: 42 min',
    ]);
    fireEvent.press(screen.getByTestId('dashboard-period-LAST_3_MONTHS'));
    await waitFor(() => expect(asked(VenueSmartFloorStatsDocument)).toHaveLength(2));
    fireEvent.press(await screen.findByText('Share report'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect((share.mock.calls[1]?.[0] as { message: string }).message).toMatch(
      /^Report for .+ to .+/,
    );
  });

  it('says so when sharing fails', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.REPORTS);
    jest.spyOn(Share, 'share').mockRejectedValue(new Error(''));
    serve([]);
    renderWithProviders(<InsightsScreen />);
    fireEvent.press(await screen.findByText('Share report'));
    expect(await screen.findByText('Sharing did not work. Try again.')).toBeTruthy();
  });

  it('offers no Share while a part of the report did not load', async () => {
    serve([
      [VenueSmartFootfallDocument, FOOTFALL],
      [VenueSmartFloorStatsDocument, new Error('Network request failed')],
    ]);
    renderWithProviders(<InsightsScreen />);
    expect(await screen.findByTestId('venue-smart-floor-retry')).toBeTruthy();
    expect(await screen.findByTestId('venue-smart-sales-total')).toBeTruthy();
    expect(screen.queryByText('Share report')).toBeNull();
  });

  it('shows each card’s own state: switched off, or Retry after a failure', async () => {
    serve([
      [VenueSmartFootfallDocument, featureOff()],
      [VenueSmartFloorStatsDocument, new Error('Network request failed')],
    ]);
    renderWithProviders(<InsightsScreen />);
    expect(
      await within(screen.getByTestId('venue-smart-footfall')).findByText('This is switched off'),
    ).toBeTruthy();
    serve([[VenueSmartFloorStatsDocument, FLOOR]]);
    fireEvent.press(await screen.findByTestId('venue-smart-floor-retry'));
    expect(await screen.findByTestId('venue-smart-floor-visits')).toBeTruthy();
  });

  it('refuses a period longer than the server reads, without asking it', async () => {
    jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-17T06:30:00Z') });
    try {
      serve([
        [VenueSmartFootfallDocument, FOOTFALL],
        [VenueSmartFloorStatsDocument, FLOOR],
      ]);
      renderWithProviders(<InsightsScreen />);
      await screen.findByTestId('venue-smart-footfall-in');
      const asked = mockRequest.mock.calls.length;
      fireEvent.press(screen.getByTestId('dashboard-period-THIS_YEAR'));
      expect(screen.getByTestId('venue-smart-insights-too-long')).toHaveTextContent(
        'Reports cover up to 3 months at a time. Pick a shorter period.',
      );
      expect(screen.queryByTestId('venue-smart-footfall')).toBeNull();
      expect(mockRequest).toHaveBeenCalledTimes(asked);
    } finally {
      jest.useRealTimers();
    }
  });
});
