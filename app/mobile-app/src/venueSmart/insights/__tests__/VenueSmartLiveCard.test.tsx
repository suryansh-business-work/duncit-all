import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { VenueSmartFloorStatsDocument, VenueSmartFootfallDocument } from '../queries';
import { LIVE_REFRESH_MS, VenueSmartLiveCard } from '../VenueSmartLiveCard';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const FOOTFALL = {
  venueFootfall: {
    total_in: 64,
    total_out: 50,
    inside_now: 14,
    hourly: [],
    peak_hour: null,
    gaps: [],
    stale: false,
  },
};
const FLOOR = {
  venueFloorStats: { average_stay_minutes: 30, visits: 9, tables_in_use: 2, total_tables: 6 },
};
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
const asked = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const figure = (testID: string) => screen.getByTestId(testID).props['aria-label'];

beforeEach(() => {
  mockRequest.mockReset();
  mockFlags = on(VENUE_SMART_FLAGS.FOOTFALL, VENUE_SMART_FLAGS.REPORTS, VENUE_SMART_FLAGS.TABLES);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('VenueSmartLiveCard', () => {
  it('shows nothing without a venue', () => {
    renderWithProviders(<VenueSmartLiveCard venueId={null} />);
    expect(screen.queryByTestId('venue-smart-live-card')).toBeNull();
    expect(asked(VenueSmartFootfallDocument)).toHaveLength(0);
  });

  it('shows nothing while neither counting nor table reports are on', () => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES);
    renderWithProviders(<VenueSmartLiveCard venueId="v1" />);
    expect(screen.queryByTestId('venue-smart-live-card')).toBeNull();
    expect(asked(VenueSmartFloorStatsDocument)).toHaveLength(0);
  });

  it('shows people inside now, today’s visitors and tables in use', async () => {
    serve([
      [VenueSmartFootfallDocument, FOOTFALL],
      [VenueSmartFloorStatsDocument, FLOOR],
    ]);
    renderWithProviders(<VenueSmartLiveCard venueId="v1" />);
    await screen.findByTestId('venue-smart-live-inside');
    expect(figure('venue-smart-live-inside')).toBe('Inside now: 14');
    expect(figure('venue-smart-live-in')).toBe('Came in today: 64');
    expect(await screen.findByTestId('venue-smart-live-tables')).toBeTruthy();
    expect(figure('venue-smart-live-tables')).toBe('Tables in use: 2 of 6');
    expect(asked(VenueSmartFootfallDocument)[0]?.[1]).toMatchObject({ venue_id: 'v1' });
  });

  it('shows only the visitors while table reports are off', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.FOOTFALL, VENUE_SMART_FLAGS.TABLES);
    serve([[VenueSmartFootfallDocument, FOOTFALL]]);
    renderWithProviders(<VenueSmartLiveCard venueId="v1" />);
    expect(await screen.findByTestId('venue-smart-live-inside')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-live-tables')).toBeNull();
    expect(asked(VenueSmartFloorStatsDocument)).toHaveLength(0);
  });

  it('shows only the tables while counting is off', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.REPORTS, VENUE_SMART_FLAGS.TABLES);
    serve([[VenueSmartFloorStatsDocument, FLOOR]]);
    renderWithProviders(<VenueSmartLiveCard venueId="v1" />);
    expect(await screen.findByTestId('venue-smart-live-tables')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-live-inside')).toBeNull();
  });

  it('asks again every minute', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      serve([
        [VenueSmartFootfallDocument, FOOTFALL],
        [VenueSmartFloorStatsDocument, FLOOR],
      ]);
      renderWithProviders(<VenueSmartLiveCard venueId="v1" />);
      await screen.findByTestId('venue-smart-live-tables');
      expect(asked(VenueSmartFootfallDocument)).toHaveLength(1);
      await act(async () => {
        jest.advanceTimersByTime(LIVE_REFRESH_MS);
      });
      expect(asked(VenueSmartFootfallDocument)).toHaveLength(2);
      expect(asked(VenueSmartFloorStatsDocument)).toHaveLength(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('offers Retry when the counts could not load', async () => {
    serve([
      [VenueSmartFootfallDocument, new Error('Network request failed')],
      [VenueSmartFloorStatsDocument, FLOOR],
    ]);
    renderWithProviders(<VenueSmartLiveCard venueId="v1" />);
    serve([
      [VenueSmartFootfallDocument, FOOTFALL],
      [VenueSmartFloorStatsDocument, FLOOR],
    ]);
    fireEvent.press(await screen.findByTestId('venue-smart-live-footfall-retry'));
    expect(await screen.findByTestId('venue-smart-live-inside')).toBeTruthy();
  });
});
