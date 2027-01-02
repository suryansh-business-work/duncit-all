import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenueOpeningHoursScreen } from '@/screens/VenueSetupScreens/VenueOpeningHoursScreen';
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
// The hour-chip sheet has its own suite; here a time is typed straight in.
jest.mock('@/components/venue-availability/TimePickerField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { TextInput } = require('react-native');
  return {
    TimePickerField: (props: { testID: string; value: string; onChange: (v: string) => void }) => (
      <TextInput testID={props.testID} value={props.value} onChangeText={props.onChange} />
    ),
  };
});
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockedVenues = useVenuesWithSettings as jest.Mock;

const frameVenue = {
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Pune',
  status: 'SUBMITTED',
  settings: { operating_hours: { open: '10:00', close: '22:00' }, weekly_off_days: [1] },
};
const refetchVenues = jest.fn();
const frame = (over: Record<string, unknown> = {}) => ({
  venues: [frameVenue],
  venue: frameVenue,
  venueId: 'v1',
  selectVenue: jest.fn(),
  isLoading: false,
  error: null,
  refetch: refetchVenues,
  ...over,
});

const calls = () => mockRequest.mock.calls.filter(([doc]) => doc === UpdateVenueSettingsDocument);

beforeEach(() => {
  jest.clearAllMocks();
  mockRequest.mockResolvedValue({ updateVenueSettings: { id: 'v1' } });
  mockedVenues.mockReturnValue(frame());
});

const mount = () => renderWithProviders(<VenueOpeningHoursScreen />);

describe('VenueOpeningHoursScreen', () => {
  it('shows the stored window and off days, and saves them through the venue settings', async () => {
    mount();
    expect(screen.getByTestId('opening-hours-open').props.value).toBe('10:00');
    expect(screen.getByTestId('opening-hours-off-1').props['aria-checked']).toBe(true);
    fireEvent.changeText(screen.getByTestId('opening-hours-close'), '23:30');
    fireEvent.press(screen.getByTestId('opening-hours-off-1'));
    fireEvent.press(screen.getByTestId('opening-hours-off-6'));
    fireEvent.press(screen.getByTestId('opening-hours-off-0'));
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    await waitFor(() => expect(screen.getByTestId('opening-hours-saved')).toBeOnTheScreen());
    expect(calls()).toEqual([
      [
        UpdateVenueSettingsDocument,
        {
          venue_doc_id: 'v1',
          input: { operating_hours: { open: '10:00', close: '23:30' }, weekly_off_days: [0, 6] },
        },
        { auth: true },
      ],
    ]);
    expect(refetchVenues).toHaveBeenCalledTimes(1);
  });

  it('refuses a closing time before the opening time, and a missing time', async () => {
    mount();
    fireEvent.changeText(screen.getByTestId('opening-hours-close'), '09:00');
    fireEvent.changeText(screen.getByTestId('opening-hours-open'), '');
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    expect(await screen.findByTestId('opening-hours-open-error')).toHaveTextContent('Pick a time');
    expect(calls()).toEqual([]);
    fireEvent.changeText(screen.getByTestId('opening-hours-open'), '10:00');
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    expect(await screen.findByTestId('opening-hours-close-error')).toHaveTextContent(
      'Closing time must be after opening time',
    );
    expect(calls()).toEqual([]);
  });

  it('puts the venue switcher above the hint, and one time field under the other', () => {
    mockedVenues.mockReturnValue(
      frame({ venues: [frameVenue, { ...frameVenue, id: 'v2', venue_name: 'Red Cafe' }] }),
    );
    mount();
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('venue-switcher')).toBeGreaterThan(-1);
    expect(page.indexOf('venue-switcher')).toBeLessThan(
      page.indexOf('When you open and close, and your weekly day off'),
    );
    const times = screen.getByTestId('opening-hours-times');
    expect(times).toHaveStyle({ flexDirection: 'column' });
    expect(times).toContainElement(screen.getByTestId('opening-hours-open'));
    expect(times).toContainElement(screen.getByTestId('opening-hours-close'));
  });

  it('says why the hours were refused and re-reads nothing', async () => {
    mockRequest.mockRejectedValue(new Error(''));
    mount();
    fireEvent.press(screen.getByTestId('opening-hours-off-3'));
    fireEvent.press(screen.getByTestId('opening-hours-save'));
    expect(await screen.findByTestId('opening-hours-error')).toHaveTextContent(
      'Could not save. Try again.',
    );
    expect(refetchVenues).not.toHaveBeenCalled();
  });

  it('says the hours back in one sentence, and stays quiet while they make no sense', () => {
    mount();
    expect(screen.getByTestId('venue-opening-hours-screen-title')).toHaveTextContent(
      'Opening hours',
    );
    expect(screen.getByTestId('opening-hours-summary')).toHaveTextContent(/Closed on Monday/);
    fireEvent.press(screen.getByTestId('opening-hours-off-1'));
    expect(screen.getByTestId('opening-hours-summary')).toHaveTextContent(/every day/i);
    fireEvent.changeText(screen.getByTestId('opening-hours-close'), '09:00');
    expect(screen.queryByTestId('opening-hours-summary')).toBeNull();
  });

  it('keeps what is being changed when the venues refresh with the same hours', () => {
    const { rerender } = mount();
    fireEvent.changeText(screen.getByTestId('opening-hours-close'), '23:30');
    mockedVenues.mockReturnValue(
      frame({ venue: { ...frameVenue, settings: { ...frameVenue.settings } } }),
    );
    rerender(<VenueOpeningHoursScreen />);
    expect(screen.getByTestId('opening-hours-close').props.value).toBe('23:30');
  });
});
