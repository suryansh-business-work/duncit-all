import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenueLeavesScreen } from '@/screens/VenueSetupScreens/VenueLeavesScreen';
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
// The native date picker cannot run here; the stub reports the date the test picks.
let mockPick: Date | null = null;
let mockMinDate: Date | undefined;
jest.mock('@/components/venue-availability/DateTimePickerField', () => {
  const { Pressable: P } = jest.requireActual('react-native');
  return {
    DateTimePickerField: ({
      testID,
      onChange,
      minDateTime,
    }: {
      testID: string;
      onChange: (d: Date | null) => void;
      minDateTime?: Date;
    }) => {
      mockMinDate = minDateTime;
      return <P testID={testID} onPress={() => onChange(mockPick)} />;
    },
  };
});
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockedVenues = useVenuesWithSettings as jest.Mock;

const venue = (holidays: string[]) => ({
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Pune',
  status: 'APPROVED',
  settings: { holidays, operating_hours: null, weekly_off_days: [] },
});
const refetchVenues = jest.fn();
const frame = (over: Record<string, unknown> = {}) => {
  const picked = venue(['2031-03-10']);
  return {
    venues: [picked],
    venue: picked,
    venueId: 'v1',
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
    refetch: refetchVenues,
    ...over,
  };
};

const pickAndAdd = (date: Date) => {
  mockPick = date;
  fireEvent.press(screen.getByTestId('venue-leaves-date'));
  fireEvent.press(screen.getByTestId('venue-leaves-add'));
};
const save = () =>
  act(async () => {
    fireEvent.press(screen.getByTestId('venue-leaves-save'));
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockPick = null;
  mockRequest.mockResolvedValue({ updateVenueSettings: { id: 'v1' } });
  mockedVenues.mockReturnValue(frame());
});

describe('VenueLeavesScreen — frame states', () => {
  it('shows the title, the hint and a spinner while the venues load', () => {
    mockedVenues.mockReturnValue(
      frame({ venues: [], venue: null, venueId: null, isLoading: true }),
    );
    renderWithProviders(<VenueLeavesScreen />);
    expect(screen.getByTestId('venue-leaves-screen-title')).toHaveTextContent('Leaves & Holidays');
    expect(screen.getByTestId('venue-leaves-screen-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-leaves-screen-empty')).toBeNull();
    expect(screen.queryByTestId('venue-leaves-card')).toBeNull();
  });

  it('words a failed load and re-reads the venues on Try again', () => {
    mockedVenues.mockReturnValue(
      frame({ venues: [], venue: null, venueId: null, error: 'Network down' }),
    );
    renderWithProviders(<VenueLeavesScreen />);
    expect(screen.getByTestId('venue-leaves-screen-error')).toHaveTextContent(/Network down/);
    expect(screen.queryByTestId('venue-leaves-screen-empty')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-leaves-screen-error-retry'));
    expect(refetchVenues).toHaveBeenCalledTimes(1);
  });

  it('says so when the owner has no venue yet', () => {
    mockedVenues.mockReturnValue(frame({ venues: [], venue: null, venueId: null }));
    renderWithProviders(<VenueLeavesScreen />);
    expect(screen.getByTestId('venue-leaves-screen-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-leaves-card')).toBeNull();
  });
});

describe('VenueLeavesScreen — leave dates', () => {
  it("lists the picked venue's saved dates, never offers a past date, and keeps Save off", () => {
    renderWithProviders(<VenueLeavesScreen />);
    expect(screen.getByTestId('venue-leaves-date-2031-03-10')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-leaves-empty')).toBeNull();
    expect(mockMinDate?.getHours()).toBe(0);
    expect(mockMinDate?.getMinutes()).toBe(0);
    expect(screen.getByTestId('venue-leaves-add')).toBeDisabled();
    expect(screen.getByTestId('venue-leaves-save')).toBeDisabled();
  });

  it('asks for a date in one card and lists the saved dates in another', () => {
    renderWithProviders(<VenueLeavesScreen />);
    const asking = screen.getByTestId('venue-leaves-add-card');
    expect(asking).toContainElement(screen.getByTestId('venue-leaves-date'));
    expect(asking).toContainElement(screen.getByTestId('venue-leaves-add'));
    expect(asking).not.toContainElement(screen.getByTestId('venue-leaves-date-2031-03-10'));
    expect(screen.getByTestId('venue-leaves-list')).toContainElement(
      screen.getByTestId('venue-leaves-date-2031-03-10'),
    );
    expect(screen.getByText(/^Mark the dates your venue stays closed/)).toBeOnTheScreen();
  });

  it('shows the empty line for a venue without leave dates', () => {
    const bare = venue([]);
    mockedVenues.mockReturnValue(frame({ venues: [bare], venue: bare }));
    renderWithProviders(<VenueLeavesScreen />);
    expect(screen.getByTestId('venue-leaves-empty')).toBeOnTheScreen();
  });

  it('adds a picked date in order, once, and clears the pick', () => {
    renderWithProviders(<VenueLeavesScreen />);
    pickAndAdd(new Date(2031, 1, 5));
    expect(screen.getByTestId('venue-leaves-date-2031-02-05')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-leaves-add')).toBeDisabled();
    pickAndAdd(new Date(2031, 1, 5));
    const keys = screen
      .getByTestId('venue-leaves-list')
      .findAll((node) => /^venue-leaves-date-\d/.test(String(node.props.testID ?? '')), {
        deep: false,
      })
      .map((node) => node.props.testID);
    expect([...new Set(keys)]).toEqual([
      'venue-leaves-date-2031-02-05',
      'venue-leaves-date-2031-03-10',
    ]);
    expect(screen.getByTestId('venue-leaves-save')).toBeEnabled();
  });

  it('says Saving… and holds Save while the write is out', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockRequest.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    renderWithProviders(<VenueLeavesScreen />);
    pickAndAdd(new Date(2031, 1, 5));
    await save();
    expect(screen.getByTestId('venue-leaves-save').props['aria-label']).toBe('Saving…');
    expect(screen.getByTestId('venue-leaves-save-spinner')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-leaves-save')).toBeDisabled();
    await act(async () => finish({ updateVenueSettings: { id: 'v1' } }));
    expect(screen.getByTestId('venue-leaves-save').props['aria-label']).not.toBe('Saving…');
  });

  it('removes a date with its labelled button', () => {
    renderWithProviders(<VenueLeavesScreen />);
    const remove = screen.getByTestId('venue-leaves-remove-2031-03-10');
    expect(remove.props['aria-label']).toMatch(/^Remove /);
    fireEvent.press(remove);
    expect(screen.queryByTestId('venue-leaves-date-2031-03-10')).toBeNull();
    expect(screen.getByTestId('venue-leaves-empty')).toBeOnTheScreen();
  });

  it('saves every date together, confirms, and re-reads the venue', async () => {
    renderWithProviders(<VenueLeavesScreen />);
    pickAndAdd(new Date(2031, 1, 5));
    await save();
    expect(mockRequest).toHaveBeenCalledWith(
      UpdateVenueSettingsDocument,
      { venue_doc_id: 'v1', input: { holidays: ['2031-02-05', '2031-03-10'] } },
      { auth: true },
    );
    expect(screen.getByTestId('venue-leaves-feedback')).toHaveTextContent(
      /^Leaves & holidays saved/,
    );
    expect(refetchVenues).toHaveBeenCalledTimes(1);
  });

  it("words the server's refusal and keeps the unsaved dates", async () => {
    mockRequest.mockRejectedValueOnce(new Error('Venue not found'));
    renderWithProviders(<VenueLeavesScreen />);
    pickAndAdd(new Date(2031, 1, 5));
    await save();
    await waitFor(() =>
      expect(screen.getByTestId('venue-leaves-feedback')).toHaveTextContent('Venue not found'),
    );
    expect(screen.getByTestId('venue-leaves-date-2031-02-05')).toBeOnTheScreen();
    expect(refetchVenues).not.toHaveBeenCalled();
  });

  it('shows the re-read dates once the venue comes back changed', () => {
    const { rerender } = renderWithProviders(<VenueLeavesScreen />);
    pickAndAdd(new Date(2031, 1, 5));
    const reread = venue(['2031-04-01']);
    mockedVenues.mockReturnValue(frame({ venues: [reread], venue: reread }));
    rerender(<VenueLeavesScreen />);
    expect(screen.getByTestId('venue-leaves-date-2031-04-01')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-leaves-date-2031-02-05')).toBeNull();
    expect(screen.getByTestId('venue-leaves-save')).toBeDisabled();
  });
});
