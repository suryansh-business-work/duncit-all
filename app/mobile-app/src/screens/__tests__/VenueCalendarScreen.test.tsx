import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { VenuePricingModel, type VenuePricingInput } from '@/generated/graphql/graphql';
import type { SavedPricing } from '@/forms/venue-pricing';
import { withDayKey } from '@/components/venue-setup/calendar/VenueCalendarCard';
import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import type { BookingDay } from '@/hooks/useVenueBookingCalendar';
import { useVenueBookingCalendar } from '@/hooks/useVenueBookingCalendar';
import { useVenuePricing } from '@/hooks/useVenuePricing';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenueCalendarScreen } from '@/screens/VenueSetupScreens/VenueCalendarScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
// Today is 10 Feb 2031, so the month shown first is February.
const mockNow = new Date(2031, 1, 10, 12, 0);
jest.mock('@/utils/app-formatter', () => ({
  ...jest.requireActual('@/utils/app-formatter'),
  appNow: () => mockNow,
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
jest.mock('@/hooks/useVenuePricing', () => ({ useVenuePricing: jest.fn() }));
jest.mock('@/hooks/useVenueBookingCalendar', () => ({ useVenueBookingCalendar: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockedVenues = useVenuesWithSettings as jest.Mock;
const mockedPricing = useVenuePricing as jest.Mock;
const mockedCalendar = useVenueBookingCalendar as jest.Mock;

const pricing: SavedPricing = {
  model: VenuePricingModel.PerPax,
  configured: true,
  base_rate: 300,
  min_pax: 1,
  max_pax: 0,
  min_hours: 1,
  max_hours: 0,
  booking_increment_minutes: 60,
  slots: [],
  operating_hours: [],
  price_rules: [],
  deposit: 100,
  cleaning_fee: 50,
  pet_fee: 25,
  gst_enabled: false,
  blocked_dates: ['2031-02-15'],
};
const bookedDay: BookingDay = {
  date: '2031-02-20',
  closed_reason: null,
  busy: [{ start: '2031-02-20T13:30:00.000Z', end: '2031-02-20T15:30:00.000Z' }],
  slots: [],
};
const venue = {
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Pune',
  status: 'APPROVED',
  settings: { holidays: ['2031-02-18'], operating_hours: null, weekly_off_days: [] },
};
const refetchVenues = jest.fn();
const refetchMonth = jest.fn();
const savePricing = jest.fn();
const pricingState = (over: Record<string, unknown> = {}) => ({
  pricing,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  save: savePricing,
  ...over,
});
const calendarState = (over: Record<string, unknown> = {}) => ({
  days: new Map([['2031-02-20', bookedDay]]),
  isLoading: false,
  error: null,
  refetch: refetchMonth,
  ...over,
});

const openDay = (dayKey: string) => fireEvent.press(screen.getByTestId(`pricing-day-${dayKey}`));
const flip = (row: 'block' | 'holiday', next: boolean) =>
  act(async () => {
    fireEvent(screen.getByTestId(`venue-calendar-day-${row}-switch`), 'valueChange', next);
  });
const sentPricing = (): VenuePricingInput => savePricing.mock.calls[0][0];

beforeEach(() => {
  jest.clearAllMocks();
  refetchMonth.mockResolvedValue(undefined);
  savePricing.mockResolvedValue(undefined);
  mockRequest.mockResolvedValue({ updateVenueSettings: { id: 'v1' } });
  mockedPricing.mockReturnValue(pricingState());
  mockedCalendar.mockReturnValue(calendarState());
  mockedVenues.mockReturnValue({
    venues: [venue],
    venue,
    venueId: 'v1',
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
    refetch: refetchVenues,
  });
});

describe('withDayKey', () => {
  it('adds or removes the day in order, and copies a list that already says so', () => {
    expect(withDayKey(['2031-02-18'], '2031-02-12', true)).toEqual(['2031-02-12', '2031-02-18']);
    expect(withDayKey(['2031-02-12', '2031-02-18'], '2031-02-12', false)).toEqual(['2031-02-18']);
    const days = ['2031-02-12'];
    const same = withDayKey(days, '2031-02-12', true);
    expect(same).toEqual(days);
    expect(same).not.toBe(days);
    expect(withDayKey([], '2031-02-12', false)).toEqual([]);
  });
});

describe('VenueCalendarScreen — the month', () => {
  it("shows this month's bookings, blocks and holidays with no prices, never a past month", () => {
    renderWithProviders(<VenueCalendarScreen />);
    expect(screen.getByTestId('venue-calendar-screen-title')).toHaveTextContent('Calendar');
    expect(screen.getByTestId('pricing-calendar-hint')).toHaveTextContent(
      /^Tap a date to block it/,
    );
    // The line about tapping a date is read before the month, not under it.
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('pricing-calendar-hint')).toBeLessThan(
      page.indexOf('pricing-calendar-period'),
    );
    expect(screen.queryByTestId('pricing-calendar-model')).toBeNull();
    expect(mockedCalendar).toHaveBeenCalledWith('v1', '2031-02-01', '2031-02-28');
    expect(mockedPricing).toHaveBeenCalledWith('v1');
    expect(screen.getByTestId('pricing-day-2031-02-12').props['aria-label']).toBe('2031-02-12');
    expect(screen.getByTestId('pricing-day-2031-02-15').props['aria-label']).toBe(
      '2031-02-15, Blocked',
    );
    expect(screen.getByTestId('pricing-day-2031-02-18').props['aria-label']).toBe(
      '2031-02-18, Leave',
    );
    expect(screen.getByTestId('pricing-day-2031-02-20').props['aria-label']).toBe(
      '2031-02-20, Booked',
    );
    expect(screen.getByTestId('pricing-day-2031-02-05').props['aria-disabled']).toBe(true);
    expect(screen.getByTestId('pricing-calendar-prev')).toBeDisabled();
  });

  it('moves a month on and back, reading each month', () => {
    renderWithProviders(<VenueCalendarScreen />);
    fireEvent.press(screen.getByTestId('pricing-calendar-next'));
    expect(mockedCalendar).toHaveBeenLastCalledWith('v1', '2031-03-01', '2031-03-31');
    expect(screen.getByTestId('pricing-calendar-prev')).toBeEnabled();
    fireEvent.press(screen.getByTestId('pricing-calendar-prev'));
    expect(mockedCalendar).toHaveBeenLastCalledWith('v1', '2031-02-01', '2031-02-28');
  });

  it("words the month's failed read before the pricing's", () => {
    mockedCalendar.mockReturnValue(calendarState({ error: 'Month failed', isLoading: true }));
    mockedPricing.mockReturnValue(pricingState({ error: 'Pricing failed' }));
    renderWithProviders(<VenueCalendarScreen />);
    expect(screen.getByTestId('pricing-calendar-error')).toHaveTextContent('Month failed');
    expect(screen.getByTestId('pricing-calendar-loading')).toBeOnTheScreen();
  });
});

describe('VenueCalendarScreen — one date', () => {
  it('opens a free date with both switches off and closes it', () => {
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-12');
    expect(screen.getByTestId('venue-calendar-day-title')).toHaveTextContent('Date');
    expect(screen.getByTestId('venue-calendar-day-block-switch').props.value).toBe(false);
    expect(screen.getByTestId('venue-calendar-day-holiday-switch').props.value).toBe(false);
    expect(screen.queryByTestId('venue-calendar-day-kept')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-calendar-day-close'));
    expect(screen.queryByTestId('venue-calendar-day-block')).toBeNull();
  });

  it('blocks a date in the saved pricing, everything else kept, then re-reads the month', async () => {
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-12');
    await flip('block', true);
    expect(sentPricing()).toMatchObject({
      model: VenuePricingModel.PerPax,
      base_rate: 300,
      deposit: 100,
      price_rules: [],
      blocked_dates: ['2031-02-12', '2031-02-15'],
    });
    expect(refetchMonth).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('venue-calendar-day-error')).toBeNull();
  });

  it('unblocks a blocked date', async () => {
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-15');
    expect(screen.getByTestId('venue-calendar-day-block-switch').props.value).toBe(true);
    await flip('block', false);
    expect(sentPricing().blocked_dates).toEqual([]);
  });

  it("marks a holiday in the venue's settings, then re-reads the venue and the month", async () => {
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-12');
    await flip('holiday', true);
    expect(mockRequest).toHaveBeenCalledWith(
      UpdateVenueSettingsDocument,
      { venue_doc_id: 'v1', input: { holidays: ['2031-02-12', '2031-02-18'] } },
      { auth: true },
    );
    expect(refetchVenues).toHaveBeenCalledTimes(1);
    expect(refetchMonth).toHaveBeenCalledTimes(1);
  });

  it('lists what is booked on a date and says those bookings stay', () => {
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-20');
    expect(screen.getByTestId('pricing-day-booked')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-calendar-day-kept')).toHaveTextContent(
      'Bookings already made for this date stay booked.',
    );
  });

  it('refuses to block while the pricing has not loaded, and says why', async () => {
    mockedPricing.mockReturnValue(pricingState({ pricing: null, error: 'Pricing failed' }));
    renderWithProviders(<VenueCalendarScreen />);
    expect(screen.getByTestId('pricing-calendar-error')).toHaveTextContent('Pricing failed');
    openDay('2031-02-12');
    await flip('block', true);
    await waitFor(() =>
      expect(screen.getByTestId('venue-calendar-day-error')).toHaveTextContent(
        'Could not load this venue. Try again.',
      ),
    );
    expect(savePricing).not.toHaveBeenCalled();
  });

  it('words a refused write, and forgets it when the date is closed', async () => {
    savePricing.mockRejectedValueOnce(new Error('Date has bookings'));
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-12');
    await flip('block', true);
    await waitFor(() =>
      expect(screen.getByTestId('venue-calendar-day-error')).toHaveTextContent('Date has bookings'),
    );
    expect(refetchMonth).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('venue-calendar-day-close'));
    openDay('2031-02-12');
    expect(screen.queryByTestId('venue-calendar-day-error')).toBeNull();
  });

  it('falls back to its own words when a holiday write fails without a message', async () => {
    mockRequest.mockRejectedValueOnce({});
    renderWithProviders(<VenueCalendarScreen />);
    openDay('2031-02-12');
    await flip('holiday', true);
    await waitFor(() =>
      expect(screen.getByTestId('venue-calendar-day-error')).toHaveTextContent(
        'Could not save. Try again.',
      ),
    );
    expect(refetchVenues).not.toHaveBeenCalled();
  });
});
