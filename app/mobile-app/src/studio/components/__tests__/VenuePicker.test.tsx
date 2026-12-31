import { fireEvent, screen, within } from '@testing-library/react-native';
import type { SwitchableVenue } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
import { VenuePicker } from '../VenuePicker';
import { VenuePickerSheet } from '../VenuePickerSheet';

const mockNavigate = jest.fn();
const mockSelect = jest.fn();
let mockVenues: {
  venues: SwitchableVenue[];
  venue: SwitchableVenue | null;
  venueId: string | null;
  isLoading: boolean;
};

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ ...mockVenues, selectVenue: mockSelect }),
}));

const cafe: SwitchableVenue = {
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Lucknow',
  status: 'APPROVED',
};
const studio: SwitchableVenue = { id: 'v2', venue_name: '', city: null, status: 'SUBMITTED' };

beforeEach(() => {
  jest.clearAllMocks();
  mockVenues = { venues: [cafe, studio], venue: cafe, venueId: 'v1', isLoading: false };
});

describe('VenuePicker', () => {
  it('names the selected venue and opens the sheet', () => {
    renderWithProviders(<VenuePicker />);
    const pill = screen.getByTestId('venue-picker');
    expect(screen.getByTestId('venue-picker-name')).toHaveTextContent('Blue Cafe');
    expect(pill.props['aria-label']).toBe('Venue: Blue Cafe');
    expect(screen.queryByTestId('venue-picker-sheet')).toBeNull();
    fireEvent.press(pill);
    expect(screen.getByTestId('venue-picker-sheet')).toBeTruthy();
  });

  it('switches venue from the sheet and closes it', () => {
    renderWithProviders(<VenuePicker />);
    fireEvent.press(screen.getByTestId('venue-picker'));
    fireEvent.press(screen.getByTestId('venue-picker-option-v2'));
    expect(mockSelect).toHaveBeenCalledWith('v2');
    expect(screen.queryByTestId('venue-picker-sheet')).toBeNull();
  });

  it('starts a new venue application from "Add a venue"', () => {
    renderWithProviders(<VenuePicker />);
    fireEvent.press(screen.getByTestId('venue-picker'));
    fireEvent.press(screen.getByTestId('venue-picker-add'));
    expect(mockNavigate).toHaveBeenCalledWith('RegisterVenue');
    expect(screen.queryByTestId('venue-picker-sheet')).toBeNull();
  });

  it('closes from the backdrop', () => {
    renderWithProviders(<VenuePicker />);
    fireEvent.press(screen.getByTestId('venue-picker'));
    fireEvent.press(screen.getByTestId('venue-picker-backdrop'));
    expect(screen.queryByTestId('venue-picker-sheet')).toBeNull();
  });

  it('shows a spinner until the first venue has loaded', () => {
    mockVenues = { venues: [], venue: null, venueId: null, isLoading: true };
    renderWithProviders(<VenuePicker />);
    expect(screen.getByTestId('venue-picker-loading')).toBeTruthy();
    expect(screen.queryByTestId('venue-picker-name')).toBeNull();
  });

  it('keeps the name on a refresh once a venue is known', () => {
    mockVenues = { ...mockVenues, isLoading: true };
    renderWithProviders(<VenuePicker />);
    expect(screen.getByTestId('venue-picker-name')).toHaveTextContent('Blue Cafe');
  });
});

describe('VenuePickerSheet', () => {
  const props = {
    open: true,
    venues: [cafe, studio],
    venueId: 'v1',
    onPick: jest.fn(),
    onAddVenue: jest.fn(),
    onClose: jest.fn(),
  };

  it('lists every venue as a radio with the picked one checked', () => {
    renderWithProviders(<VenuePickerSheet {...props} />);
    const first = screen.getByTestId('venue-picker-option-v1');
    const second = screen.getByTestId('venue-picker-option-v2');
    expect(first.props['aria-checked']).toBe(true);
    expect(second.props['aria-checked']).toBe(false);
    expect(within(first).getByText('Lucknow · APPROVED')).toBeTruthy();
    expect(within(second).getByText('Untitled venue')).toBeTruthy();
    expect(within(second).getByText('SUBMITTED')).toBeTruthy();
    expect(screen.getByTestId('venue-picker-title')).toHaveTextContent('Choose a venue');
  });

  it('shows a venue with no city or status without a second line', () => {
    renderWithProviders(
      <VenuePickerSheet {...props} venues={[{ id: 'v3', venue_name: 'Loft' }]} venueId={null} />,
    );
    const row = screen.getByTestId('venue-picker-option-v3');
    expect(within(row).getAllByText(/./)).toHaveLength(1);
  });

  it('offers "Add a venue" as a button after the venues', () => {
    renderWithProviders(<VenuePickerSheet {...props} />);
    const add = screen.getByTestId('venue-picker-add');
    expect(add.props.role).toBe('button');
    expect(add.props['aria-checked']).toBeUndefined();
    expect(within(add).getByText('Add a venue')).toBeTruthy();
    fireEvent.press(add);
    expect(props.onAddVenue).toHaveBeenCalled();
  });

  it('renders nothing while closed', () => {
    renderWithProviders(<VenuePickerSheet {...props} open={false} />);
    expect(screen.queryByTestId('venue-picker-sheet')).toBeNull();
  });
});
