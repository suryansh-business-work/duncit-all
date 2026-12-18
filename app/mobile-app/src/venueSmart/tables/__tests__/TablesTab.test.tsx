import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { SaveVenueSmartTableDocument, VenueSmartTablesDocument } from '../queries';
import { VenueSmartFloorScreen } from '../../shared/VenueSmartEntryScreens';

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
let mockVenues: { venueId: string | null; isLoading: boolean };
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockVenues }));
const mockNavigate = jest.fn();
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
  useIsFocused: () => mockFocused,
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const T1 = {
  id: 't1',
  label: 'T1',
  area: 'Window',
  floor: 'Ground',
  seats: 4,
  status: 'AVAILABLE',
  status_changed_at: minutesAgo(0),
  status_source: 'STAFF',
};
const R1 = {
  id: 'r1',
  label: 'R1',
  area: '',
  floor: 'Roof',
  seats: 2,
  status: 'IN_USE',
  status_changed_at: minutesAgo(65),
  status_source: 'CAMERA',
};
const plan = (tables: object[], floors: string[]) => ({ venueTables: { tables, floors } });

beforeEach(() => {
  jest.clearAllMocks();
  mockRoutes.clear();
  mockFlags = on(VENUE_SMART_FLAGS.TABLES);
  mockVenues = { venueId: 'v1', isLoading: false };
  mockFocused = true;
});

const render = () => renderWithProviders(<VenueSmartFloorScreen />);

describe('Tables tab: states', () => {
  it('says it is switched off and asks nothing while TABLES is off', () => {
    mockFlags = undefined;
    render();
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('waits for the venue list, then asks for a venue when there is none', () => {
    mockVenues = { venueId: null, isLoading: true };
    const { rerender } = render();
    expect(screen.getByTestId('tables-venue-loading')).toBeTruthy();
    mockVenues = { venueId: null, isLoading: false };
    rerender(<VenueSmartFloorScreen />);
    expect(screen.getByText('Add a venue first to set up its tables.')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('spins while the floor loads', () => {
    render();
    expect(screen.getByTestId('tables-loading')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(VenueSmartTablesDocument, { venue_id: 'v1' });
  });

  it('says a failed load plainly and loads again on Try again', async () => {
    let calls = 0;
    mockRoutes.set(VenueSmartTablesDocument, () => {
      calls += 1;
      if (calls === 1) throw new Error('network');
      return plan([T1], ['Ground']);
    });
    render();
    expect(await screen.findByText('Your tables did not load.')).toBeTruthy();
    fireEvent.press(within(screen.getByTestId('tables-failed-retry')).getByText('Try again'));
    expect(await screen.findByText('T1')).toBeTruthy();
  });

  it('shows the switched-off note when the server says the feature is off', async () => {
    mockRoutes.set(VenueSmartTablesDocument, () => {
      throw new ApiError('off', 200, { code: 'FEATURE_DISABLED' });
    });
    render();
    expect(await screen.findByText('This is switched off')).toBeTruthy();
  });

  it('offers Add table on an empty floor', async () => {
    mockRoutes.set(VenueSmartTablesDocument, () => plan([], []));
    render();
    expect(await screen.findByText('No tables yet')).toBeTruthy();
    fireEvent.press(screen.getByTestId('tables-empty-add'));
    expect(screen.getByText('Add a table')).toBeTruthy();
  });
});

describe('Tables tab: the floor', () => {
  it('shows each table with its seats and status word, and opens it on a tap', async () => {
    mockRoutes.set(VenueSmartTablesDocument, () => plan([T1, R1], ['Ground', 'Roof']));
    render();
    expect(await screen.findByText('T1')).toBeTruthy();
    expect(screen.getByText('4 seats · Window')).toBeTruthy();
    expect(screen.getByText('2 seats')).toBeTruthy();
    expect(within(screen.getByTestId('table-card-status-t1')).getByText('Free')).toBeTruthy();
    expect(within(screen.getByTestId('table-card-status-r1')).getByText('Occupied')).toBeTruthy();
    expect(screen.getByLabelText('T1, Free, Just now')).toBeTruthy();
    expect(screen.getByTestId('table-card-time-r1')).toHaveTextContent('1 h 5 min');
    fireEvent.press(screen.getByTestId('table-card-r1'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartTable', { id: 'r1' });
  });

  it('counts the shown floor’s tables by status', async () => {
    mockRoutes.set(VenueSmartTablesDocument, () => plan([T1, R1], ['Ground', 'Roof']));
    render();
    expect(await screen.findByTestId('tables-count-AVAILABLE')).toHaveTextContent('Free: 1');
    expect(screen.getByTestId('tables-count-IN_USE')).toHaveTextContent('Occupied: 1');
    expect(screen.getByTestId('tables-count-CLEANING')).toHaveTextContent('Needs cleaning: 0');
    fireEvent.press(screen.getByTestId('floor-chip-Roof'));
    expect(screen.getByTestId('tables-count-AVAILABLE')).toHaveTextContent('Free: 0');
  });

  it('moves the time on as the minutes pass', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      mockRoutes.set(VenueSmartTablesDocument, () =>
        plan([{ ...T1, status_changed_at: new Date().toISOString() }], ['Ground']),
      );
      render();
      expect(await screen.findByTestId('table-card-time-t1')).toHaveTextContent('Just now');
      await act(async () => {
        jest.advanceTimersByTime(2 * 60_000);
      });
      expect(screen.getByTestId('table-card-time-t1')).toHaveTextContent('2 min');
    } finally {
      jest.useRealTimers();
    }
  });

  it("shows the camera's word only while table monitoring is on", async () => {
    mockRoutes.set(VenueSmartTablesDocument, () => plan([T1, R1], ['Ground', 'Roof']));
    const { unmount } = render();
    await screen.findByText('R1');
    expect(screen.queryByText('Camera says occupied')).toBeNull();
    unmount();
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.TABLE_MONITORING);
    render();
    await screen.findByText('R1');
    expect(screen.getByTestId('table-card-camera-r1')).toBeTruthy();
    expect(screen.queryByTestId('table-card-camera-t1')).toBeNull();
  });

  it('filters by floor, and falls back to every floor when the picked one empties', async () => {
    let floors = ['Ground', 'Roof'];
    mockRoutes.set(VenueSmartTablesDocument, () =>
      plan(floors.includes('Roof') ? [T1, R1] : [T1], floors),
    );
    const { rerender } = render();
    await screen.findByText('T1');
    expect(screen.getByTestId('floor-chip-all').props['aria-selected']).toBe(true);
    fireEvent.press(screen.getByTestId('floor-chip-Roof'));
    expect(screen.queryByText('T1')).toBeNull();
    expect(screen.getByText('R1')).toBeTruthy();
    fireEvent.press(screen.getByTestId('floor-chip-all'));
    expect(screen.getByText('T1')).toBeTruthy();
    fireEvent.press(screen.getByTestId('floor-chip-Roof'));
    // The owner deletes R1 on its page and comes back.
    floors = ['Ground'];
    mockFocused = false;
    rerender(<VenueSmartFloorScreen />);
    mockFocused = true;
    rerender(<VenueSmartFloorScreen />);
    expect(await screen.findByText('T1')).toBeTruthy();
    expect(screen.queryByTestId('floor-chip-all')).toBeNull();
  });
});

describe('Tables tab: add a table', () => {
  beforeEach(() => {
    mockRoutes.set(VenueSmartTablesDocument, () => plan([T1], ['Ground']));
  });

  const openForm = async () => {
    render();
    await screen.findByText('T1');
    fireEvent.press(screen.getByTestId('tables-add'));
  };

  it('says what is missing and sends nothing', async () => {
    await openForm();
    fireEvent.press(screen.getByTestId('table-form-save'));
    expect(await screen.findByText('Name the table')).toBeTruthy();
    expect(screen.getByText('Enter the number of seats')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalledWith(SaveVenueSmartTableDocument, expect.anything());
  });

  it('saves the new table, closes and reads the floor again', async () => {
    const saved = jest.fn(() => ({ saveVenueTable: { id: 't9' } }));
    mockRoutes.set(SaveVenueSmartTableDocument, saved);
    await openForm();
    fireEvent.changeText(screen.getByTestId('field-label'), ' T9 ');
    fireEvent.changeText(screen.getByTestId('field-seats'), '6a');
    fireEvent.changeText(screen.getByTestId('field-area'), 'Patio');
    fireEvent.press(screen.getByTestId('table-form-save'));
    await waitFor(() => expect(screen.queryByText('Add a table')).toBeNull());
    expect(saved).toHaveBeenCalledWith({
      input: { venue_id: 'v1', label: 'T9', seats: 6, area: 'Patio', floor: '' },
    });
    await waitFor(() =>
      expect(
        mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartTablesDocument),
      ).toHaveLength(2),
    );
  });

  it("keeps the form open with the server's words when the save is refused, and closes on Cancel", async () => {
    mockRoutes.set(SaveVenueSmartTableDocument, () => {
      throw new Error('There is already a table called T1');
    });
    await openForm();
    fireEvent.changeText(screen.getByTestId('field-label'), 'T1');
    fireEvent.changeText(screen.getByTestId('field-seats'), '2');
    fireEvent.press(screen.getByTestId('table-form-save'));
    expect(await screen.findByText('There is already a table called T1')).toBeTruthy();
    expect(screen.getByText('Add a table')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('table-form-cancel'));
    });
    expect(screen.queryByText('Add a table')).toBeNull();
  });
});
